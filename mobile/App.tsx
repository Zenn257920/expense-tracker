import { useCallback, useEffect, useRef, useState, type PropsWithChildren } from "react";
import { ActivityIndicator, Alert, Modal, Pressable, RefreshControl, ScrollView, StatusBar, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from "expo-speech-recognition";
import { formatDate, formatMoney } from "../src/lib/format";
import { parseVoiceTransaction } from "../src/lib/parse-voice-transaction";
import { getYangonDateString } from "../src/lib/yangon-date";
import { isValidAmount, isValidDate, isValidLoanAmount } from "../src/lib/validation";
import type { ApiResponse, LoanApiRecord, LoanListResponse, LoanPaymentHistory, LoanPaymentRecord, TransactionListResponse } from "../src/types/api";
import type { Category, DashboardSummary, RecentTransaction, TransactionType } from "../src/types/dashboard";
import type { LoanType } from "../src/types/loan";
import { ApiError, apiOrigin, query, request, session, signIn, type User } from "./src/api";
import { Badge, Button, Card, Chips, Field, Glyph, Heading, Icon, IconButton, Message, Sheet, c, s, type IconName } from "./src/ui";
import { CashFlow } from "./src/chart";
import { DateField } from "./src/calendar";
import { categoryPercent } from "./src/chart-model";
import { shareTransactions } from "./src/export-transactions";

const errText = (err: unknown) => err instanceof Error ? err.message : "Something went wrong.";
const id = encodeURIComponent;
const moneyTypes = [{key:"expense",label:"Expense"},{key:"income",label:"Income"}] as const;
const moneyOptions = [...moneyTypes];
const loanOptions = [{key:"borrowed",label:"Borrowed"},{key:"lent",label:"Lent"}] as const;
const amountNumber = (x:string) => Number(x.replace(/,/g,""));
const lowerEmail = (x:string) => x.trim().toLowerCase();

type Expire = () => void;

function useAction(expire?: Expire) {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function act(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setMessage("");
    try { await fn(); } catch (err) {
      if (err instanceof ApiError && err.status === 401 && expire) expire();
      else setMessage(errText(err));
    } finally { lock.current = false; setBusy(false); }
  }
  return { act, busy, message, setMessage };
}
function useResource<T>(fetcher: () => Promise<T>, expire: Expire) {
  const [value, setValue] = useState<T>();
  const [problem, setProblem] = useState("");
  const [busy,setBusy] = useState(true);
  const serial = useRef(0);
  const refresh = useCallback(async () => {
    const n = ++serial.current;
    setBusy(true); setProblem("");
    try {
      const result = await fetcher();
      if (n === serial.current) setValue(result);
    } catch (err) {
      if (n === serial.current) {
        setValue(undefined);
        if (err instanceof ApiError && err.status === 401) expire();
        else setProblem(errText(err));
      }
    } finally { if (n === serial.current) setBusy(false); }
  },[expire,fetcher]);
  useEffect(() => { void refresh(); return () => { serial.current++; }; }, [refresh]);
  return { value, problem, busy, refresh };
}
function Page({children,busy,refresh,center}: PropsWithChildren<{busy?:boolean;refresh?:()=>void;center?:boolean}>) {
  return <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={[s.page,center&&{flexGrow:1,justifyContent:"center",maxWidth:455}]}
    refreshControl={refresh?<RefreshControl refreshing={!!busy} onRefresh={refresh} tintColor={c.accent} colors={[c.accent]} progressBackgroundColor={c.raised}/>:undefined}>{children}</ScrollView>;
}
function Empty({text,detail,icon="wallet",action}:{text:string;detail?:string;icon?:IconName;action?:()=>void}) {
  return <Card style={{alignItems:"center",paddingVertical:24}}><Glyph name={icon} tone="blue"/><Text style={s.h}>{text}</Text>{!!detail&&<Text style={{...s.muted,textAlign:"center"}}>{detail}</Text>}
    {!!action&&<Button label="Add transaction" icon="plus" onPress={action} tone="secondary"/>}</Card>;
}
function Skeleton({label}:{label:string}) {return <Card style={{minHeight:112,justifyContent:"center",alignItems:"center"}}><ActivityIndicator color={c.accent}/><Text style={s.muted}>{label}</Text></Card>;}
function confirm(title:string, text:string, run:()=>void) {
  Alert.alert(title,text,[{text:"Cancel",style:"cancel"},{text:"Delete",style:"destructive",onPress:run}]);
}
function Login({onSuccess}:{onSuccess:(user:User)=>void}) {
  const [mode,setMode]=useState<"login"|"signup"|"otp"|"reset">("login");
  const [email,setEmail]=useState("");
  const [name,setName]=useState("");
  const [password,setPassword]=useState("");
  const [repeat,setRepeat]=useState("");
  const [show,setShow]=useState(false);
  const [showRepeat,setShowRepeat]=useState(false);
  const [otp,setOtp]=useState("");
  const [sentAt,setSentAt]=useState(0);
  const [clock,setClock]=useState(0);
  const [notice,setNotice]=useState("");
  const {act,busy,message,setMessage}=useAction();
  const remaining=Math.max(0,Math.ceil((sentAt+600000-clock)/1000));
  const resend=Math.max(0,Math.ceil((sentAt+60000-clock)/1000));
  useEffect(()=>{
    if(mode!=="otp")return;
    const timer=setInterval(()=>setClock(Date.now()),1000);
    return ()=>clearInterval(timer);
  },[mode]);
  const change=(next:typeof mode)=>{if(!busy){setMode(next);setNotice("");setMessage("");setShow(false);setShowRepeat(false);}};
  async function sendCode(address:string) {
    await request("/auth/send-signup-otp","POST",{email:address});
    const now=Date.now();setSentAt(now);setClock(now);setOtp("");setMode("otp");
  }
  function submit(){
    void act(async()=>{
      const address=lowerEmail(email);
      if(!/^\S+@\S+\.\S+$/.test(address))throw new Error("Enter a valid email address.");
      if(mode==="reset"){
        await request("/auth/request-password-reset","POST",{email:address,redirectTo:apiOrigin+"/reset-password"});
        setNotice("If the account exists, a reset link was sent. Open it from your email, then sign in here.");
      }else if(mode==="signup"){
        if(!name.trim()||password.length<8)throw new Error("Enter your name and a password of at least 8 characters.");
        if(password!==repeat)throw new Error("The two passwords don’t match.");
        await sendCode(address);
      }else if(mode==="otp"){
        if(remaining===0)throw new Error("This code has expired. Request a new one.");
        if(!/^\d{6}$/.test(otp))throw new Error("Enter the six-digit code.");
        await request("/auth/verify-signup-otp","POST",{email:address,otp});
        await request("/auth/sign-up/email","POST",{email:address,name:name.trim(),password});
        try {const user=await signIn(address,password);setPassword("");setRepeat("");onSuccess(user);}
        catch {setMode("login");setNotice("Your account was created. Sign in with your new password.");}
      }else{
        if(!password)throw new Error("Enter your password.");
        const user=await signIn(address,password);setPassword("");onSuccess(user);
      }
    });
  }
  const title={login:"Welcome back",signup:"Create your account",otp:"Check your email",reset:"Reset your password"}[mode];
  const intro={
    login:["Sign in to continue to your dashboard.","သင့်ငွေစာရင်းကို ဆက်ကြည့်ရန် ဝင်ရောက်ပါ။"],
    signup:["Start managing your personal finances.","ကိုယ်ပိုင်ငွေစာရင်းကို စတင်စီမံပါ။"],
    otp:[`Enter the 6-digit verification code sent to ${email.trim()}.`,"ပို့ထားတဲ့ ၆ လုံးကုဒ်ကို အောက်မှာ ရိုက်ထည့်ပါ။"],
    reset:["We’ll send a secure password reset link to your email.","စကားဝှက် ပြန်သတ်မှတ်ရန် လင့်ခ်ကို အီးမေးလ်သို့ ပို့ပါမယ်။"],
  }[mode];
  const trailing=(shown:boolean,toggle:()=>void)=><IconButton icon={shown?"eyeOff":"eye"} label={shown?"Hide password":"Show password"} size={36} tone="ghost" onPress={toggle}/>;
  return <Page center>
    <Card style={{padding:21,gap:16}}>
      <View style={s.row}><Glyph name="wallet" tone="blue"/><View><Text style={s.brand}>MyFinance</Text><Text style={s.small}>Personal finance</Text></View></View>
      <View style={s.block}><Text accessibilityRole="header" style={s.title}>{title}</Text>
        <Text style={s.muted}>{intro[0]}</Text><Text style={s.muted}>{intro[1]}</Text></View>
      <Message text={message}/>
      {!!notice&&<View style={[s.row,{backgroundColor:c.blueWash,padding:10,borderRadius:8}]}><Icon name="mail" size={16} color={c.accent}/><Text style={{...s.body,flex:1}}>{notice}</Text></View>}
      {mode==="signup"&&<Field label="Name" icon="user" value={name} onChangeText={setName} autoComplete="name" placeholder="Your name" editable={!busy}/>}
      {mode!=="otp"&&<Field label="Email" icon="mail" value={email} onChangeText={setEmail} autoComplete="email" autoCapitalize="none" keyboardType="email-address" editable={!busy} placeholder="name@example.com"/>}
      {(mode==="login"||mode==="signup")&&<Field label="Password" icon="lock" value={password} onChangeText={setPassword} secureTextEntry={!show} autoComplete={mode==="login"?"current-password":"new-password"}
        hint={mode==="signup"?"At least 8 characters":undefined} editable={!busy} trailing={trailing(show,()=>setShow(!show))} placeholder="••••••••" onSubmitEditing={mode==="login"?submit:undefined}/>}
      {mode==="signup"&&<Field label="Confirm password" icon="lock" value={repeat} onChangeText={setRepeat} secureTextEntry={!showRepeat} autoComplete="new-password" editable={!busy} trailing={trailing(showRepeat,()=>setShowRepeat(!showRepeat))}/>}
      {mode==="otp"&&<Field label="Verification code" value={otp} onChangeText={x=>setOtp(x.replace(/\D/g,"").slice(0,6))} keyboardType="number-pad" autoComplete="one-time-code" editable={!busy} maxLength={6}
        hint={remaining===0?"This code has expired. Request a new one below.":`Code expires in ${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,"0")}`}/>}
      {mode==="login"&&<View style={{alignItems:"flex-end",marginTop:-7}}><Button label="Forgot password?" tone="ghost" disabled={busy} onPress={()=>change("reset")}/></View>}
      <Button label={{login:"Sign in",signup:"Send verification code",otp:"Verify & create account",reset:"Email reset link"}[mode]} busy={busy} onPress={submit}/>
      {mode==="otp"?<View style={s.between}>
        <Button label="Change email" tone="ghost" disabled={busy} onPress={()=>change("signup")}/>
        <Button label={resend?`Resend code (${resend}s)`:"Resend code"} tone="ghost" disabled={busy||resend>0} onPress={()=>{void act(()=>sendCode(lowerEmail(email)));}}/>
      </View>:<View style={{...s.row,justifyContent:"center",flexWrap:"wrap"}}>
        {mode!=="reset"&&<Text style={s.muted}>{mode==="login"?"New to MyFinance?":"Already have an account?"}</Text>}
        <Button label={mode==="login"?"Create account":"Back to sign in"} tone="ghost" disabled={busy} onPress={()=>change(mode==="login"?"signup":"login")}/>
      </View>}
    </Card>
  </Page>;
}
const signedMoney=(value:string|number,sign="+")=>{
  const n=Number(value);return (n<0?"−":sign)+formatMoney(Math.abs(n));
};
function Dashboard({expire,onAdd,revision}:{expire:Expire;onAdd:()=>void;revision:number}) {
  const loader=useCallback(async()=>{void revision;return (await request<ApiResponse<DashboardSummary>>("/dashboard/summary")).data;},[revision]);
  const {refresh,value,busy,problem}=useResource(loader,expire);
  const [type,setType]=useState<TransactionType>("expense");
  const net=value?Number(value.thisMonthIncome)-Number(value.thisMonthExpenses):0;
  const breakdown=value?.categoryBreakdown?.filter(x=>x.type===type)??[];
  const total=breakdown.reduce((sum,x)=>sum+Number(x.total),0);
  const overview=[["Income",signedMoney(value?.thisMonthIncome??0),c.green],["Expenses",signedMoney(value?.thisMonthExpenses??0,"−"),c.red],["Net",signedMoney(net),net<0?c.red:c.green]] as const;
  return <Page refresh={refresh} busy={busy}>
    <View style={{alignItems:"flex-end"}}><Button label="Add transaction" icon="plus" onPress={onAdd}/></View>
    <Message text={problem}/>
    {problem&&<Button label="Try again" tone="secondary" onPress={refresh}/>}
    {busy&&!value&&<Skeleton label="Loading your balance…"/>}
    {value&&<>
      <Card style={{gap:14}}>
        <View style={s.row}><Glyph name="wallet" tone="blue"/><View style={{flex:1,gap:4}}><Text style={s.heroLabel}>Total Balance</Text>
          <Text selectable style={s.heroValue} adjustsFontSizeToFit numberOfLines={1}>{signedMoney(value.balance,"")}</Text></View></View>
        <View style={s.divider}/>
        <Text style={s.heroLabel}>This month</Text>
        <View style={{flexDirection:"row",gap:8}}>
          {overview.map(([label,amount,color])=><View key={label} style={{flex:1,gap:4}}><Text style={s.small}>{label}</Text>
            <Text style={{color,fontSize:13,fontWeight:"700",fontVariant:["tabular-nums"]}} adjustsFontSizeToFit numberOfLines={1}>{amount}</Text></View>)}
        </View>
        <View style={s.divider}/>
        <View style={s.block}><Text style={s.heroLabel}>Outstanding</Text><Text style={s.muted}>Borrowed {formatMoney(value.borrowedRemaining)} · Lent {formatMoney(value.lentRemaining)}</Text></View>
      </Card>
      <Card>
        <View style={s.row}><Glyph name="tag" tone="blue"/><Heading title={type==="expense"?"Spending by category":"Income by category"} detail={type==="expense"?"Where your money went this month.":"Where your money came from this month."}/></View>
        <Chips options={[{key:"expense",label:"Expenses"},{key:"income",label:"Income"}]} value={type} onChange={setType}/>
        {!breakdown.length?<View style={{alignItems:"center",gap:9,paddingVertical:12}}><Text style={s.muted}>No {type==="expense"?"expenses":"income"} this month</Text><Button label="Add transaction" tone="secondary" icon="plus" onPress={onAdd}/></View>:
        breakdown.map(row=>{
          const percent=categoryPercent(Number(row.total),total);
          return <View key={row.categoryName} style={s.block}>
            <View style={s.between}><View style={[s.row,{flex:1}]}><Icon name={type==="income"?"arrowUp":"arrowDown"} size={16} color={type==="income"?c.green:c.red}/><Text style={[s.body,{flex:1}]} numberOfLines={1}>{row.categoryName}</Text></View><Text style={s.small}>{formatMoney(row.total)} · {percent}%</Text></View>
            <View accessibilityRole="progressbar" accessibilityLabel={`${row.categoryName}, ${percent} percent`} accessibilityValue={{min:0,max:100,now:percent}} style={{backgroundColor:c.raised,height:6,borderRadius:3}}>
              <View style={{backgroundColor:c.accent,height:6,borderRadius:3,width:`${percent}%`}}/>
            </View>
          </View>;
        })}
      </Card>
      <CashFlow summary={value}/>
    </>}
  </Page>;
}
const loadCategories = async () => (await request<ApiResponse<Category[]>>("/categories")).data;
function TransactionForm({ item, categories, close, expire, done }: {item: RecentTransaction|null; categories:Category[];close:()=>void;expire:Expire;done:()=>void}) {
  const [kind,setKind] = useState<TransactionType>(item?.type??"expense");
  const [category,setCategory] = useState(item?.categoryId??"");
  const [amount,setAmount] = useState(item?.amount??"");
  const [description,setDescription] = useState(item?.description??"");
  const [date,setDate] = useState(item?.transactionDate.slice(0,10)??getYangonDateString());
  const [speechLocale,setSpeechLocale] = useState<"my-MM"|"en-US">("my-MM");
  const [listening,setListening] = useState(false);
  const [transcript,setTranscript] = useState("");
  const [voiceNote,setVoiceNote] = useState("");
  const {act,busy,message} = useAction(expire);
  useSpeechRecognitionEvent("start",()=>setListening(true));
  useSpeechRecognitionEvent("end",()=>setListening(false));
  useSpeechRecognitionEvent("result",(event)=>{
    if (!event.isFinal) return;
    const spoken=event.results[0]?.transcript;
    if (!spoken) return;
    setTranscript(spoken);
    const parsed=parseVoiceTransaction(spoken,categories);
    if (parsed.type) setKind(parsed.type);
    setCategory(parsed.categoryId??"");
    if (parsed.amount!==null && !parsed.amountAmbiguous) setAmount(String(parsed.amount));
    if (parsed.description) setDescription(parsed.description);
    setDate(parsed.transactionDate);
    setVoiceNote("Review the amount, category, and date before saving.");
  });
  useSpeechRecognitionEvent("error",(event)=>{
    setListening(false);
    if (event.error!=="aborted") setVoiceNote("Speech recognition unavailable. Try another language or enter the fields manually.");
  });
  useEffect(()=>()=>{ ExpoSpeechRecognitionModule.abort(); },[]);
  const beginVoice=async()=>{
    if (listening) { ExpoSpeechRecognitionModule.stop(); return; }
    try {
      const permission=await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if(!permission.granted) {setVoiceNote("Microphone access was denied. You can still type the transaction.");return;}
      setVoiceNote("");
      ExpoSpeechRecognitionModule.start({lang:speechLocale,interimResults:false,continuous:false});
    } catch { setVoiceNote("Speech recognition isn't available on this device."); }
  };
  return <Sheet title={item?"Edit transaction":"Add transaction"} subtitle="Record your income or expenses." close={()=>{if(!busy)close();}}>
    <Message text={message}/>
    <Card>
      <View style={s.row}><Glyph name="mic" tone="blue"/><Heading title="Add by voice" detail="Speak in Burmese or English, then review the filled fields."/><IconButton icon="mic" label={listening?"Stop listening":"Speak transaction"} tone={listening?"danger":"primary"} onPress={()=>void beginVoice()}/></View>
      <Chips options={[{key:"my-MM",label:"မြန်မာ"},{key:"en-US",label:"English"}]} value={speechLocale} onChange={setSpeechLocale}/>
      {!!transcript&&<Text style={s.body}>{transcript}</Text>}
      {!!voiceNote&&<Text accessibilityLiveRegion="polite" style={s.muted}>{voiceNote}</Text>}
      {listening&&<Badge label="Listening…" tone="red"/>}
    </Card>
    <Card>
      <Text style={s.h}>Transaction details</Text>
      <Chips options={moneyOptions} value={kind} onChange={key=>{if(key!==kind){setKind(key);setCategory("");}}}/>
      <Field label="Amount (MMK)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0" />
      <Text style={s.heroLabel}>Category</Text>
      <Chips options={categories.filter(x=>x.type===kind).map(x=>({key:x.id,label:x.name}))} value={category} onChange={setCategory} loose/>
      {!categories.some(x=>x.type===kind)&&<Text style={s.muted}>Create an appropriate category from the Categories tab first.</Text>}
      <Field label="Description" value={description} onChangeText={setDescription} maxLength={500} placeholder="What was it for?"/>
      <DateField label="Transaction date" value={date} onChange={setDate}/>
    </Card>
    <Button label={item?"Save changes":"Save transaction"} icon="check" busy={busy} onPress={()=>{void act(async()=>{
      if(!category || !isValidAmount(amountNumber(amount)) || !isValidDate(date) || !description.trim()) throw new Error("Choose a category and enter a valid amount, date, and description.");
      await request(item?"/transactions/"+id(item.id):"/transactions",item?"PATCH":"POST",{categoryId:category,amount:amountNumber(amount),description:description.trim(),transactionDate:date});
      done();
    });}}/>
  </Sheet>;
}
function Transactions({expire,onAdd,revision}:{expire:Expire;onAdd:()=>void;revision:number}) {
  const [draft,setDraft]=useState("");
  const [search,setSearch]=useState("");
  const [filtersOpen,setFiltersOpen]=useState(false);
  const [startDraft,setStartDraft]=useState("");
  const [endDraft,setEndDraft]=useState("");
  const [dates,setDates]=useState({start:"",end:""});
  const [type,setType]=useState<TransactionType|"all">("all");
  const [category,setCategory]=useState("");
  const [page,setPage]=useState(1);
  const [editing,setEditing]=useState<RecentTransaction>();
  const [detail,setDetail]=useState<RecentTransaction>();
  const loader=useCallback(()=>{void revision;return request<TransactionListResponse>("/transactions"+query({page,limit:20,search,type,categoryId:category,startDate:dates.start,endDate:dates.end}));},[page,search,type,category,dates,revision]);
  const result=useResource(loader,expire);
  const categories=useResource(loadCategories,expire);
  const {act,busy,message,setMessage}=useAction(expire);
  const active=[type!=="all",!!category,!!dates.start,!!dates.end].filter(Boolean).length;
  const apply=()=>{
    if(startDraft&&endDraft&&startDraft>endDraft){setMessage("Start date should be before the end date.");return;}
    setMessage("");setDates({start:startDraft,end:endDraft});setSearch(draft.trim());setPage(1);setFiltersOpen(false);
  };
  const clear=()=>{
    setMessage("");setType("all");setCategory("");setStartDraft("");setEndDraft("");setDates({start:"",end:""});setDraft("");setSearch("");setPage(1);
  };
  return <Page busy={result.busy} refresh={()=>{void result.refresh();void categories.refresh();}}>
    <View style={s.between}><Heading title="Transactions" detail="Search and manage your income and expenses."/><IconButton icon="plus" label="Add transaction" tone="primary" onPress={onAdd}/></View>
    <Message text={result.problem||categories.problem||(!detail?message:"")}/>
    <View style={[s.row,{alignItems:"center"}]}>
      <View style={{flex:1}}>
        <Field label="" accessibilityLabel="Search description or category" icon="search"
          placeholder="Search description or category…" value={draft} onChangeText={setDraft} returnKeyType="search"
          onSubmitEditing={()=>{setSearch(draft.trim());setPage(1);}} trailing={draft?<IconButton icon="close" label="Clear search" size={30} tone="ghost" onPress={()=>{setDraft("");setSearch("");setPage(1);}}/>:undefined}/>
      </View>
      <IconButton icon="download" label="Export filtered transactions as CSV" disabled={busy||result.busy||!result.value?.totals.count} onPress={()=>{void act(()=>shareTransactions({search,type,categoryId:category,startDate:dates.start,endDate:dates.end}));}} size={45}/>
      <IconButton icon="filter" label={active?`Filters, ${active} active`:"Filters"} onPress={()=>setFiltersOpen(!filtersOpen)} tone={filtersOpen||active?"primary":"default"} size={45}/>
    </View>
    {filtersOpen&&<Card>
      <View style={s.between}><Heading title="Filters"/><Badge label={active?`${active} active`:"All transactions"} tone="blue"/></View>
      <Chips options={[{key:"all",label:"All"},...moneyOptions]} value={type} onChange={key=>{setType(key);setCategory("");setPage(1);}}/>
      <Text style={s.heroLabel}>Category</Text>
      <Chips options={[{key:"",label:"All categories"},...(categories.value??[]).filter(x=>type==="all"||x.type===type).map(x=>({key:x.id,label:x.name}))]} value={category} onChange={key=>{setCategory(key);setPage(1);}} loose/>
      <DateField label="From" value={startDraft} onChange={setStartDraft} clearable/><DateField label="To" value={endDraft} onChange={setEndDraft} clearable/>
      <View style={s.wrap}><Button label="Apply filters" icon="filter" onPress={apply}/><Button label="Clear filters" tone="secondary" onPress={clear}/></View>
    </Card>}
    {result.busy&&!result.value&&<Skeleton label="Loading transactions…"/>}
    {result.problem&&<Button label="Try again" tone="secondary" onPress={result.refresh}/>}
    {result.value&&!result.busy&&<>
      <View style={s.block}><Text style={s.small}>{result.value.totals.count} {result.value.totals.count===1?"transaction":"transactions"}{active||search?" · Filtered results":""}</Text>
        <Text style={s.small}><Text style={{color:c.green}}>Income {formatMoney(result.value.totals.income)}</Text>{" · "}<Text style={{color:c.red}}>Expenses {formatMoney(result.value.totals.expense)}</Text></Text></View>
      {!result.value.data.length ? <Empty icon="arrows" text={search||active?"No matching transactions":"No transactions yet"} detail={search||active?"Try different filters or add a transaction.":"Add your first transaction to see it here."} action={onAdd}/> :
      <Card style={{paddingHorizontal:12,paddingVertical:2,gap:0}}>
        {result.value.data.map((item,i)=>{
          const income=item.type==="income";
          return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`${item.description}, ${formatMoney(item.amount)}, ${item.categoryName}`} onPress={()=>{setDetail(item);setMessage("");}}
            style={({pressed})=>[s.row,{minHeight:72,paddingVertical:10,borderTopWidth:i?1:0,borderTopColor:c.line,opacity:pressed?0.7:1}]}>
            <Glyph name={income?"arrowUp":"arrowDown"} tone={income?"green":"red"}/>
            <View style={{flex:1,gap:3}}><Text style={[s.body,{fontWeight:"700"}]} numberOfLines={1}>{item.description}</Text><Text style={s.small} numberOfLines={1}>{item.categoryName} · {formatDate(item.transactionDate)}</Text></View>
            <View style={{alignItems:"flex-end",maxWidth:"37%"}}><Text numberOfLines={1} adjustsFontSizeToFit style={{color:income?c.green:c.red,fontSize:13,fontWeight:"700",fontVariant:["tabular-nums"]}}>{signedMoney(income?item.amount:-Number(item.amount))}</Text></View>
            <Icon name="chevron" size={14} color={c.muted}/>
          </Pressable>;
        })}
      </Card>}
      {result.value.pagination.totalPages>1&&<View style={s.between}>
        <IconButton icon="back" label="Previous page" disabled={page<=1} onPress={()=>setPage(page-1)}/>
        <Text style={s.muted}>Page {page} of {result.value.pagination.totalPages}</Text>
        <IconButton icon="chevron" label="Next page" disabled={page>=result.value.pagination.totalPages} onPress={()=>setPage(page+1)}/>
      </View>}
    </>}
    {detail&&<Sheet title="Transaction details" close={()=>{if(!busy)setDetail(undefined);}}>
      <Message text={message}/>
      <Card><View style={s.row}><Glyph name={detail.type==="income"?"arrowUp":"arrowDown"} tone={detail.type==="income"?"green":"red"}/><Heading title={detail.description} detail={`${detail.categoryName} · ${formatDate(detail.transactionDate)}`}/></View>
        <Text style={s.heroValue}>{formatMoney(detail.amount)}</Text><Badge label={detail.type==="income"?"Income":"Expense"} tone={detail.type==="income"?"green":"red"}/></Card>
      <Button label="Edit transaction" icon="edit" disabled={!categories.value||busy} onPress={()=>{setEditing(detail);setDetail(undefined);}}/>
      <Button label="Delete transaction" icon="trash" tone="danger" busy={busy} onPress={()=>confirm("Delete transaction?","This removes it from your account, including the website.",()=>{void act(async()=>{
        await request("/transactions/"+id(detail.id),"DELETE");setDetail(undefined);if(result.value?.data.length===1&&page>1)setPage(page-1);else void result.refresh();
      });})}/>
    </Sheet>}
    {editing&&categories.value&&<TransactionForm item={editing} categories={categories.value} expire={expire} close={()=>setEditing(undefined)} done={()=>{setEditing(undefined);void result.refresh();}}/>}
  </Page>;
}
function Categories({expire,onChange}:{expire:Expire;onChange:()=>void}) {
  const result=useResource(loadCategories,expire);
  const [editing,setEditing]=useState<Category|null|undefined>();
  const [name,setName]=useState("");
  const [kind,setKind]=useState<TransactionType>("expense");
  const [filter,setFilter]=useState<TransactionType|"all">("all");
  const [search,setSearch]=useState("");
  const {act,busy,message,setMessage}=useAction(expire);
  const shown=(result.value??[]).filter(x=>(filter==="all"||filter===x.type)&&x.name.toLowerCase().includes(search.trim().toLowerCase()));
  function edit(item?:Category){setMessage("");setEditing(item??null);setName(item?.name??"");setKind(item?.type??"expense");}
  return <Page busy={result.busy} refresh={result.refresh}>
    <View style={s.between}><Heading title="Categories" detail="Organize your transactions by type."/><IconButton icon="plus" label="Add a category" tone="primary" onPress={()=>edit()}/></View>
    <Message text={result.problem||(editing===undefined?message:"")}/>
    <Card><View style={s.row}><Glyph name="tag" tone="blue"/><Heading title="Your categories" detail="Create and manage your income and expense categories."/></View>
      <Field label="" accessibilityLabel="Search categories" icon="search" value={search} onChangeText={setSearch} placeholder="Search categories…"/>
      <Chips options={[{key:"all",label:"All"},...moneyOptions]} value={filter} onChange={setFilter}/>
    </Card>
    {result.busy&&!result.value&&<Skeleton label="Loading categories…"/>}
    {!result.busy&&!shown.length&&!result.problem&&<Empty icon="tag" text={search?"No matching categories":"No categories yet"} detail="Add a category to start organizing your transactions."/>}
    {shown.length>0&&<Card style={{paddingVertical:2,paddingHorizontal:12,gap:0}}>
      {shown.map((item,i)=><View key={item.id} style={[s.between,{borderTopWidth:i?1:0,borderTopColor:c.line,minHeight:65,paddingVertical:8}]}>
        <View style={[s.row,{flex:1}]}><Glyph name="tag" tone={item.type==="income"?"green":"red"}/>
          <View style={{flex:1,gap:4}}><Text style={[s.body,{fontWeight:"700"}]} numberOfLines={1}>{item.name}</Text><Text style={{...s.small,color:item.type==="income"?c.green:c.red}}>{item.type==="income"?"Income":"Expense"}</Text></View>
        </View>
        <IconButton icon="edit" label={`Edit ${item.name}`} tone="ghost" onPress={()=>edit(item)}/>
        <IconButton icon="trash" label={`Delete ${item.name}`} tone="ghost" disabled={busy} onPress={()=>confirm("Delete this category?","The server will keep any category in use by transactions.",()=>{void act(async()=>{await request("/categories/"+id(item.id),"DELETE");void result.refresh();onChange();});})}/>
      </View>)}
    </Card>}
    {editing!==undefined&&<Sheet title={editing?"Edit category":"Add a category"} subtitle="Categories make income and spending easier to understand." close={()=>{if(!busy){setEditing(undefined);setMessage("");}}}>
      <Message text={message}/>
      <Card><Field label="Category name" value={name} onChangeText={setName} maxLength={64} autoFocus placeholder="e.g. Food"/>
        <Text style={s.heroLabel}>Type</Text><Chips options={moneyOptions} value={kind} onChange={setKind}/></Card>
      <Button label={editing?"Save changes":"Add category"} icon={editing?"check":"plus"} busy={busy} onPress={()=>{void act(async()=>{
        if(!name.trim())throw new Error("Enter a category name.");
        await request(editing?"/categories/"+id(editing.id):"/categories",editing?"PATCH":"POST",{name:name.trim(),type:kind});
        setEditing(undefined);void result.refresh();onChange();
      });}}/>
    </Sheet>}
  </Page>;
}
function LoanForm({item,close,done,expire}:{item:LoanApiRecord|null;close:()=>void;done:()=>void;expire:Expire}) {
  const [kind,setKind]=useState<LoanType>(item?.type??"borrowed");
  const [name,setName]=useState(item?.personName??"");
  const [amount,setAmount]=useState(item?String(item.amount):"");
  const [interest,setInterest]=useState(item?String(item.interestRate):"0");
  const [start,setStart]=useState(item?.startDate?.slice(0,10)??getYangonDateString());
  const [end,setEnd]=useState(item?.dueDate?.slice(0,10)??"");
  const [description,setDescription]=useState(item?.description??"");
  const {act,busy,message}=useAction(expire);
  return <Sheet title={item?"Edit loan":"Add loan"} close={()=>{if(!busy)close();}}>
    <Message text={message}/>
    <Chips options={[...loanOptions]} value={kind} onChange={setKind}/>
    <Field label="Person's name" value={name} onChangeText={setName}/>
    <Field label="Principal (MMK)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad"/>
    <Field label="Interest rate (%)" value={interest} onChangeText={setInterest} keyboardType="decimal-pad"/>
    <DateField label="Start date" value={start} onChange={setStart}/>
    <DateField label="Due date" value={end} onChange={setEnd}/>
    <Field label="Note (optional)" value={description} onChangeText={setDescription} maxLength={500}/>
    <Button label="Save loan" busy={busy} onPress={()=>{void act(async()=>{
      const rate=Number(interest);
      if(!name.trim()||!isValidLoanAmount(amountNumber(amount))||!Number.isFinite(rate)||rate<0||rate>100) throw new Error("Enter a name, a valid amount, and an interest rate between 0 and 100.");
      if(!isValidDate(start)||!isValidDate(end)||end<start) throw new Error("Enter valid dates. The due date cannot be before the start date.");
      await request(item?"/loans/"+id(item.id):"/loans",item?"PATCH":"POST",{personName:name.trim(),type:kind,amount:amountNumber(amount),interestRate:rate,borrowedDate:start,dueDate:end,description:description.trim()});
      done();
    });}}/>
  </Sheet>;
}
function PaymentForm({loanId,item,expire,done,close}:{loanId:string;item:LoanPaymentRecord|null;expire:Expire;done:()=>void;close:()=>void}) {
  const [amount,setAmount]=useState(item?String(item.amount):"");
  const [date,setDate]=useState(item?.paymentDate.slice(0,10)??getYangonDateString());
  const [note,setNote]=useState(item?.note??"");
  const {act,busy,message}=useAction(expire);
  return <Sheet title={item?"Edit payment":"Record payment"} close={()=>{if(!busy)close();}}>
    <Message text={message}/>
    <Field label="Payment amount (MMK)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad"/>
    <DateField label="Payment date" value={date} onChange={setDate}/>
    <Field label="Note (optional)" value={note} onChangeText={setNote} maxLength={500}/>
    <Button label="Save payment" busy={busy} onPress={()=>{void act(async()=>{
      if(!isValidLoanAmount(amountNumber(amount))||!isValidDate(date)) throw new Error("Enter a valid amount and payment date.");
      await request("/loans/"+id(loanId)+"/payments"+(item?"/"+id(item.id):""),item?"PATCH":"POST",{amount:amountNumber(amount),paymentDate:date,note:note.trim()});
      done();
    });}}/>
  </Sheet>;
}
function LoanHistory({loan,close,changed,expire}:{loan:LoanApiRecord;close:()=>void;changed:()=>void;expire:Expire}) {
  const [editing,setEditing]=useState<LoanPaymentRecord|null|undefined>();
  const key="/loans/"+id(loan.id)+"/payments";
  const loader=useCallback(async()=>(await request<ApiResponse<LoanPaymentHistory>>(key)).data,[key]);
  const result=useResource(loader,expire);
  const {act,busy,message}=useAction(expire);
  const saved=()=>{setEditing(undefined);void result.refresh();changed();};
  if (editing!==undefined) return <PaymentForm loanId={loan.id} item={editing} expire={expire} done={saved} close={()=>setEditing(undefined)}/>;
  return <Sheet title={loan.personName+" · Payments"} close={close}>
    <Message text={message||result.problem}/>
    {result.busy && <ActivityIndicator color={c.accent}/>}
    {result.problem && <Button label="Try again" onPress={result.refresh}/>}
    {result.value && <>
      <Card><Text style={s.h}>{formatMoney(result.value.loan.remainingAmount)} remaining</Text><Text style={s.muted}>Paid {formatMoney(result.value.loan.paidAmount)}</Text></Card>
      {result.value.loan.remainingAmount>0 && <Button label="Record payment" onPress={()=>setEditing(null)}/>}
      {!result.value.payments.length && <Empty text="No payments recorded yet."/>}
      {result.value.payments.map(item=><Card key={item.id}><Text style={s.h}>{formatMoney(item.amount)}</Text><Text style={s.muted}>{item.paymentDate.slice(0,10)} {item.note?"· "+item.note:""}</Text>
        <View style={s.wrap}><Button label="Edit" tone="secondary" onPress={()=>setEditing(item)}/>
        <Button label="Delete" tone="danger" busy={busy} onPress={()=>confirm("Delete payment?","The balance will be recalculated by the server.",()=>{void act(async()=>{await request(key+"/"+id(item.id),"DELETE");saved();});})}/></View>
      </Card>)}
    </>}
  </Sheet>;
}
function Loans({expire}:{expire:Expire}) {
  const loader=useCallback(()=>request<LoanListResponse>("/loans"),[]);
  const result=useResource(loader,expire);
  const [editing,setEditing]=useState<LoanApiRecord|null|undefined>();
  const [history,setHistory]=useState<LoanApiRecord>();
  const [kind,setKind]=useState<LoanType|"all">("all");
  const {act,busy,message}=useAction(expire);
  const all=result.value?.data??[];
  const shown=all.filter(item=>kind==="all"||item.type===kind);
  const sum=(type:LoanType)=>all.filter(item=>item.type===type).reduce((total,item)=>total+Number(item.remainingAmount),0);
  return <Page busy={result.busy} refresh={result.refresh}>
    <View style={s.between}><Heading title="Loan Management" detail="Track loans, due dates, and payments."/><IconButton icon="plus" label="Add loan" tone="primary" onPress={()=>setEditing(null)}/></View>
    <Message text={result.problem||message}/>
    {result.busy&&!result.value&&<Skeleton label="Loading loans…"/>}
    {result.value&&<>
      <Card><View style={s.row}><Glyph name="loan" tone="blue"/><Heading title="Outstanding balance"/></View>
        <View style={{flexDirection:"row",gap:12}}>
          <View style={{flex:1,gap:4}}><Text style={s.small}>Borrowed</Text><Text style={{...s.h,color:c.red,fontVariant:["tabular-nums"]}} adjustsFontSizeToFit numberOfLines={1}>{formatMoney(sum("borrowed"))}</Text></View>
          <View style={{flex:1,gap:4}}><Text style={s.small}>Lent</Text><Text style={{...s.h,color:c.green,fontVariant:["tabular-nums"]}} adjustsFontSizeToFit numberOfLines={1}>{formatMoney(sum("lent"))}</Text></View>
        </View>
      </Card>
      <Chips options={[{key:"all",label:"All loans"},...loanOptions]} value={kind} onChange={setKind}/>
    </>}
    {!result.busy&&!shown.length&&!result.problem&&<Empty icon="loan" text="No loans to show" detail="Add a loan to start tracking balances and repayments."/>}
    {shown.map(item=>{
      const paid=Number(item.paidAmount), principal=Number(item.amount); const percent=categoryPercent(paid,principal);
      return <Card key={item.id}>
        <View style={s.between}><Glyph name={item.type==="lent"?"arrowUp":"arrowDown"} tone={item.type==="lent"?"green":"red"}/>
          <Heading title={item.personName} detail={item.type==="lent"?"Lent":"Borrowed"}/>
          <Badge label={{active:"Active",partially_paid:"Partially paid",paid:"Paid",overdue:"Overdue"}[item.status]} tone={item.status==="paid"?"green":item.status==="overdue"?"red":item.status==="partially_paid"?"yellow":"blue"}/>
        </View>
        <View style={s.divider}/>
        <View style={s.between}><View style={{flex:1,gap:3}}><Text style={s.small}>Remaining balance</Text><Text style={{...s.h,fontVariant:["tabular-nums"]}}>{formatMoney(item.remainingAmount)}</Text></View>
          <View style={{alignItems:"flex-end",gap:3}}><Text style={s.small}>Due date</Text><Text style={s.muted}>{formatDate(item.dueDate)}</Text></View></View>
        <Text style={s.small}>{formatMoney(paid)} paid of {formatMoney(principal)}</Text>
        <View accessibilityRole="progressbar" accessibilityLabel="Loan repaid" accessibilityValue={{min:0,max:100,now:percent}} style={{height:5,backgroundColor:c.raised,borderRadius:5}}>
          <View style={{backgroundColor:c.accent,height:5,borderRadius:5,width:`${percent}%`}}/>
        </View>
        <View style={s.wrap}><Button label="Payments" tone="secondary" icon="wallet" onPress={()=>setHistory(item)}/>
          <IconButton icon="edit" label={`Edit loan for ${item.personName}`} tone="ghost" onPress={()=>setEditing(item)}/>
          <IconButton icon="trash" label={`Delete loan for ${item.personName}`} tone="ghost" disabled={busy} onPress={()=>confirm("Delete this loan?","This removes its loan record and associated payment history from your account.",()=>{void act(async()=>{await request("/loans/"+id(item.id),"DELETE");void result.refresh();});})}/>
        </View>
      </Card>;
    })}
    {!!result.value?.recentPayments?.length&&<Card><Heading title="Recent payments" detail="Latest repayments on your loans."/>
      {result.value.recentPayments.map(p=><View key={p.id} style={s.between}><View style={s.row}><Glyph name="wallet"/><View><Text style={s.body}>{p.personName}</Text><Text style={s.small}>{formatDate(p.paymentDate)}</Text></View></View><Text style={s.body}>{formatMoney(p.amount)}</Text></View>)}
    </Card>}
    {editing!==undefined&&<LoanForm item={editing} expire={expire} close={()=>setEditing(undefined)} done={()=>{setEditing(undefined);void result.refresh();}}/>}
    {history&&<LoanHistory loan={history} expire={expire} close={()=>setHistory(undefined)} changed={()=>void result.refresh()}/>}
  </Page>;
}
function Settings({user,onUser,expire,goLoans}:{user:User;onUser:(value:User|null)=>void;expire:Expire;goLoans:()=>void}) {
  const [name,setName]=useState(user.name);
  const [otp,setOtp]=useState("");
  const [current,setCurrent]=useState("");
  const [next,setNext]=useState("");
  const [repeat,setRepeat]=useState("");
  const [form,setForm]=useState<"name"|"password"|"email"|null>(null);
  const [notice,setNotice]=useState("");
  const {act,busy,message,setMessage}=useAction(expire);
  function run(fn:()=>Promise<void>){setNotice("");void act(fn);}
  const open=(x:typeof form)=>{setForm(x);setMessage("");setNotice("");};
  return <Page>
    <Heading title="Settings" detail="Manage your account and security preferences."/>
    {!form&&<Message text={message}/>}
    {!form&&!!notice&&<Card><Text accessibilityLiveRegion="polite" style={s.body}>{notice}</Text></Card>}
    <Card>
      <View style={s.row}><Glyph name="user" tone="blue"/><Heading title={user.name||"Your account"} detail={user.email}/></View>
      <Badge label={user.emailVerified?"Email verified":"Email not verified"} tone={user.emailVerified?"green":"yellow"}/>
      <View style={s.divider}/>
      <Button label="Edit display name" icon="edit" tone="secondary" onPress={()=>open("name")}/>
      {!user.emailVerified&&<Button label="Verify email" icon="mail" tone="secondary" onPress={()=>open("email")}/>}
    </Card>
    <Card><View style={s.row}><Glyph name="lock" tone="blue"/><Heading title="Security" detail="Update your password or sign out on this device."/></View>
      <Button label="Change password" icon="lock" tone="secondary" onPress={()=>open("password")}/>
      <Button label="Sign out" icon="logout" tone="danger" busy={busy&&!form} onPress={()=>Alert.alert("Sign out of MyFinance?","You can sign back in at any time.",[{text:"Cancel",style:"cancel"},{text:"Sign out",style:"destructive",onPress:()=>run(async()=>{await request("/auth/sign-out","POST");onUser(null);})}])}/>
    </Card>
    <Card><View style={s.row}><Glyph name="loan" tone="blue"/><Heading title="Loan Management" detail="See borrowed and lent balances and payment history."/></View>
      <Button label="Open loans" icon="chevron" tone="secondary" onPress={goLoans}/></Card>
    {form&&<Sheet title={{name:"Edit display name",password:"Change password",email:"Verify email"}[form]} close={()=>{if(!busy){open(null);setCurrent("");setNext("");setRepeat("");}}}>
      <Message text={message}/>{!!notice&&<Text style={s.muted}>{notice}</Text>}
      {form==="name"&&<><Card><Field label="Display name" icon="user" value={name} onChangeText={setName}/></Card>
        <Button label="Save name" icon="check" busy={busy} onPress={()=>run(async()=>{
          if(!name.trim())throw new Error("Enter a name.");
          await request("/auth/update-user","POST",{name:name.trim()});onUser(await session());setForm(null);setNotice("Name saved.");
        })}/></>}
      {form==="email"&&<><Card><Text style={s.body}>{user.email}</Text>
        <Button label="Send verification code" busy={busy} tone="secondary" onPress={()=>run(async()=>{await request("/auth/send-my-email-otp","POST");setNotice("Verification code sent.");})}/>
        <Field label="Verification code" value={otp} onChangeText={x=>setOtp(x.replace(/\D/g,"").slice(0,6))} keyboardType="number-pad" autoComplete="one-time-code" maxLength={6}/></Card>
        <Button label="Verify email" icon="check" busy={busy} onPress={()=>run(async()=>{
          if(!/^\d{6}$/.test(otp))throw new Error("Enter the six-digit code.");
          await request("/auth/verify-my-email","POST",{otp});onUser(await session());setForm(null);setNotice("Email verified.");
        })}/></>}
      {form==="password"&&<><Card><Field label="Current password" value={current} onChangeText={setCurrent} secureTextEntry autoComplete="current-password"/>
        <Field label="New password" value={next} onChangeText={setNext} secureTextEntry autoComplete="new-password" hint="At least 8 characters."/>
        <Field label="Confirm new password" value={repeat} onChangeText={setRepeat} secureTextEntry autoComplete="new-password"/>
        <Text style={s.muted}>Your other sessions will be signed out after the password is changed.</Text></Card>
        <Button label="Save new password" icon="lock" busy={busy} onPress={()=>run(async()=>{
          if(!current||next.length<8||next!==repeat)throw new Error("Enter your current password and match both new passwords (at least 8 characters).");
          await request("/auth/change-password","POST",{currentPassword:current,newPassword:next,revokeOtherSessions:true});
          setCurrent("");setNext("");setRepeat("");onUser(await session());setForm(null);setNotice("Password updated.");
        })}/></>}
    </Sheet>}
  </Page>;
}
const tabs = [
  {key:"dashboard",label:"Dashboard",icon:"dashboard"},
  {key:"transactions",label:"Transactions",icon:"arrows"},
  {key:"categories",label:"Categories",icon:"tag"},
  {key:"loans",label:"Loans",icon:"loan"},
  {key:"settings",label:"Settings",icon:"settings"},
] as const;
type Tab=typeof tabs[number]["key"];
const slots=[tabs[0],tabs[1],null,tabs[2],tabs[4]] as const;

function SignedIn({user,onUser,expire}:{user:User;onUser:(value:User|null)=>void;expire:Expire}) {
  const [tab,setTab]=useState<Tab>("dashboard");
  const [menu,setMenu]=useState(false);
  const [adding,setAdding]=useState(false);
  const [revision,setRevision]=useState(0);
  const categories=useResource(loadCategories,expire);
  const onAdd=()=>setAdding(true);
  const label=tabs.find(x=>x.key===tab)?.label??"MyFinance";
  return <>
    <View style={s.top}>
      <IconButton icon="menu" label="Open MyFinance menu" tone="ghost" onPress={()=>setMenu(true)}/>
      <View style={{backgroundColor:c.line,width:1,height:20}}/><Text accessibilityRole="header" style={{...s.body,fontWeight:"700",flex:1}}>{label}</Text>
      <View style={[s.row,{paddingRight:4}]}><Icon name="wallet" color={c.accent} size={18}/><Text style={{...s.small,color:c.muted,fontWeight:"600"}}>MyFinance</Text></View>
    </View>
    {tab==="dashboard"&&<Dashboard expire={expire} onAdd={onAdd} revision={revision}/>}
    {tab==="transactions"&&<Transactions expire={expire} onAdd={onAdd} revision={revision}/>}
    {tab==="categories"&&<Categories expire={expire} onChange={()=>void categories.refresh()}/>}
    {tab==="loans"&&<Loans expire={expire}/>}
    {tab==="settings"&&<Settings user={user} onUser={onUser} expire={expire} goLoans={()=>setTab("loans")}/>}
    <View style={s.nav} accessibilityLabel="Primary navigation">
      {slots.map((item,i)=>item?<Pressable key={item.key} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{selected:item.key===tab}} onPress={()=>setTab(item.key)} style={({pressed})=>[s.navItem,{opacity:pressed?0.65:1}]}>
        <Icon name={item.icon} size={20} color={item.key===tab?c.accent:c.muted}/>
        <Text numberOfLines={1} adjustsFontSizeToFit style={[s.navLabel,item.key===tab&&{color:c.accent}]}>{item.label}</Text>
      </Pressable>:<View key={`add-${i}`} style={s.navItem}><IconButton icon="plus" label="Quick add transaction" size={48} tone="primary" onPress={onAdd}/></View>)}
    </View>
    {menu&&<Modal transparent visible animationType="fade" onRequestClose={()=>setMenu(false)} statusBarTranslucent>
      <View style={{flex:1,flexDirection:"row",backgroundColor:"rgba(0,0,0,0.68)"}}>
        <SafeAreaView edges={["top","bottom","left"]} style={{width:"79%",maxWidth:320,backgroundColor:c.surface,borderColor:c.line,borderRightWidth:1}}>
          <View style={{padding:14,gap:12}}>
            <View style={s.between}><View style={s.row}><Glyph name="wallet" tone="blue"/><View><Text style={s.h}>MyFinance</Text><Text style={s.small}>Personal finance</Text></View></View>
              <IconButton icon="close" label="Close menu" tone="ghost" onPress={()=>setMenu(false)}/></View>
            <View style={s.divider}/>
            {tabs.map(item=><Pressable key={item.key} accessibilityRole="button" accessibilityState={{selected:item.key===tab}} onPress={()=>{setTab(item.key);setMenu(false);}}
              style={[s.row,{minHeight:49,paddingHorizontal:11,borderRadius:9,backgroundColor:item.key===tab?c.blueWash:"transparent"}]}>
              <Icon name={item.icon} size={20} color={item.key===tab?c.accent:c.muted}/><Text style={{...s.body,color:item.key===tab?c.accent:c.ink}}>{item.label}</Text>
            </Pressable>)}
          </View>
        </SafeAreaView>
        <Pressable style={{flex:1}} accessibilityRole="button" accessibilityLabel="Dismiss menu" onPress={()=>setMenu(false)}/>
      </View>
    </Modal>}
    {adding&&(categories.value?<TransactionForm item={null} categories={categories.value} expire={expire} close={()=>setAdding(false)} done={()=>{setAdding(false);setRevision(n=>n+1);}}/>:
      <Sheet title="Add transaction" close={()=>setAdding(false)}>
        {categories.problem?<><Message text={categories.problem}/><Button label="Retry loading categories" tone="secondary" onPress={categories.refresh}/></>:<Skeleton label="Loading categories…"/>}
      </Sheet>)}
  </>;
}

function Root(){
  const [user,setUser]=useState<User|null|undefined>();
  const [issue,setIssue]=useState("");
  const restore=useCallback(async()=>{
    setIssue("");
    try{setUser(await session());}
    catch(e){if(e instanceof ApiError&&e.status===401)setUser(null);else setIssue(errText(e));}
  },[]);
  const expire=useCallback(()=>setUser(null),[]);
  useEffect(()=>{void restore();},[restore]);
  return <SafeAreaView style={s.safe}>
    <StatusBar barStyle="light-content"/>
    {user===undefined?<Page center><Card><View style={s.row}><Glyph name="wallet" tone="blue"/><Text style={s.brand}>MyFinance</Text></View>
      <Text style={s.h}>Opening your account</Text>
      {issue?<><Message text={issue}/><Button label="Try again" onPress={restore}/></>:<ActivityIndicator color={c.accent}/>}
    </Card></Page>:!user?<Login onSuccess={setUser}/>:<SignedIn user={user} onUser={setUser} expire={expire}/>}
  </SafeAreaView>;
}
export default function App(){return <SafeAreaProvider><Root/></SafeAreaProvider>;}
