import { useCallback, useEffect, useRef, useState, type PropsWithChildren } from "react";
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StatusBar, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from "expo-speech-recognition";
import { formatMoney } from "../src/lib/format";
import { parseVoiceTransaction } from "../src/lib/parse-voice-transaction";
import { getYangonDateString } from "../src/lib/yangon-date";
import { isValidAmount, isValidDate, isValidLoanAmount } from "../src/lib/validation";
import type { ApiResponse, LoanApiRecord, LoanListResponse, LoanPaymentHistory, LoanPaymentRecord, TransactionListResponse } from "../src/types/api";
import type { Category, DashboardSummary, RecentTransaction, TransactionType } from "../src/types/dashboard";
import type { LoanType } from "../src/types/loan";
import { ApiError, apiOrigin, query, request, session, signIn, type User } from "./src/api";
import { Button, Card, Chips, Field, Message, Sheet, c, s } from "./src/ui";

const errText = (err: unknown) => err instanceof Error ? err.message : "Something went wrong.";
const id = encodeURIComponent;
const moneyTypes = [{key:"expense",label:"Expense"},{key:"income",label:"Income"}] as const;
const moneyOptions = [...moneyTypes];
const loanOptions = [{key:"borrowed",label:"Borrowed"},{key:"lent",label:"Lent"}] as const;
const amountNumber = (x:string) => Number(x.replace(/,/g,""));
const lowerEmail = (x:string) => x.trim().toLowerCase();
const dateLabel = "Date (YYYY-MM-DD)";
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
function Page({ children, busy, refresh }: PropsWithChildren<{busy?:boolean;refresh?:()=>void}>) {
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.page}
    refreshControl={refresh ? <RefreshControl refreshing={!!busy} onRefresh={refresh} tintColor={c.accent} /> : undefined}>{children}</ScrollView>;
}
function Empty({ text }: {text:string}) { return <Card><Text style={s.muted}>{text}</Text></Card>; }
function confirm(title:string, text:string, run:()=>void) {
  Alert.alert(title,text,[{text:"Cancel",style:"cancel"},{text:"Delete",style:"destructive",onPress:run}]);
}
function Login({ onSuccess }: { onSuccess: (user:User) => void }) {
  const [mode,setMode] = useState<"login"|"signup"|"otp"|"reset">("login");
  const [email,setEmail] = useState("");
  const [name,setName] = useState("");
  const [password,setPassword] = useState("");
  const [otp,setOtp] = useState("");
  const [notice,setNotice] = useState("");
  const {act,busy,message,setMessage} = useAction();
  const change = (next:typeof mode) => { if (!busy) { setMode(next); setNotice(""); setMessage(""); } };
  function submit() {
    void act(async () => {
      const address = lowerEmail(email);
      if (!/^\S+@\S+\.\S+$/.test(address)) throw new Error("Enter a valid email address.");
      if (mode === "reset") {
        await request("/auth/request-password-reset","POST",{email:address,redirectTo:apiOrigin+"/reset-password"});
        setNotice("If the account exists, a reset link was sent. Open the link from your email, then sign in here.");
      } else if (mode === "signup") {
        if (!name.trim() || password.length < 8) throw new Error("Enter your name and a password of at least 8 characters.");
        await request("/auth/send-signup-otp","POST",{email:address});
        setMode("otp"); setNotice("Check your email for the six-digit verification code.");
      } else if (mode === "otp") {
        if (!/^\d{6}$/.test(otp)) throw new Error("Enter the six-digit code.");
        await request("/auth/verify-signup-otp","POST",{email:address,otp});
        await request("/auth/sign-up/email","POST",{email:address,name:name.trim(),password});
        setMode("login"); setNotice("Account created. Sign in with your new password.");
      } else {
        if (!password) throw new Error("Enter your password.");
        const user = await signIn(address,password); setPassword(""); onSuccess(user);
      }
    });
  }
  return <Page>
    <View style={s.hero}><Text style={s.heroLabel}>MYFINANCE / NATIVE</Text><Text style={s.heroValue}>Know where your money goes.</Text><Text style={s.heroLabel}>Use your existing web account to keep the same records.</Text></View>
    <Card>
      <Text style={s.h}>{{login:"Sign in",signup:"Create an account",otp:"Verify your email",reset:"Reset password"}[mode]}</Text>
      <Message text={message} />
      {!!notice && <Text style={s.body}>{notice}</Text>}
      {mode === "signup" && <Field label="Full name" value={name} onChangeText={setName} autoComplete="name" editable={!busy}/>}
      <Field label="Email" value={email} onChangeText={setEmail} autoComplete="email" autoCapitalize="none" keyboardType="email-address" editable={!busy && mode!=="otp"}/>
      {(mode === "login" || mode === "signup") && <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode==="login"?"current-password":"new-password"} editable={!busy} onSubmitEditing={submit}/>}
      {mode === "otp" && <Field label="Verification code" value={otp} onChangeText={setOtp} keyboardType="number-pad" editable={!busy} maxLength={6}/>}
      <Button label={{login:"Sign in",signup:"Email verification code",otp:"Verify and create account",reset:"Email reset link"}[mode]} busy={busy} onPress={submit}/>
      {mode === "otp" && <Button label="Resend code" tone="secondary" busy={busy} onPress={() => { void act(async() => { await request("/auth/send-signup-otp","POST",{email:lowerEmail(email)}); setNotice("Verification code sent."); }); }} />}
      {mode === "login" ? <View style={s.wrap}>
        <Button label="Create account" tone="secondary" busy={busy} onPress={() => change("signup")} />
        <Button label="Forgot password?" tone="secondary" busy={busy} onPress={() => change("reset")} />
      </View> : <Button label="Back to sign in" tone="secondary" busy={busy} onPress={() => change("login")} />}
    </Card>
  </Page>;
}
function Dashboard({ expire }: {expire:Expire}) {
  const loader = useCallback(async () => (await request<ApiResponse<DashboardSummary>>("/dashboard/summary")).data,[]);
  const {refresh,value,busy,problem} = useResource(loader,expire);
  const max = Math.max(1,...(value?.monthlyTrend ?? []).flatMap(x=>[Number(x.expenses),Number(x.income)]));
  return <Page refresh={refresh} busy={busy}>
    <Message text={problem}/>
    {problem && <Button label="Try again" onPress={refresh}/>}
    {value && <>
      <View style={s.hero}><Text style={s.heroLabel}>CURRENT BALANCE</Text><Text style={s.heroValue}>{formatMoney(value.balance)}</Text></View>
      <Card><Text style={s.h}>This month</Text>
        <Text style={s.body}>Income · {formatMoney(value.thisMonthIncome)}</Text>
        <Text style={s.body}>Expenses · {formatMoney(value.thisMonthExpenses)}</Text>
        <Text style={s.muted}>Total income {formatMoney(value.totalIncome)} · Total expenses {formatMoney(value.totalExpenses)}</Text>
      </Card>
      <Card><Text style={s.h}>Six-month cash flow</Text>
        <Text style={s.muted}>Green: income / red: expense</Text>
        {value.monthlyTrend.map(x=><View key={x.month} style={s.block}>
          <Text style={s.muted}>{x.month} · {formatMoney(x.income)} / {formatMoney(x.expenses)}</Text>
          <View style={{height:6,width:`${Math.max(0,Number(x.income)/max*100)}%`,backgroundColor:c.accent,borderRadius:3}}/>
          <View style={{height:6,width:`${Math.max(0,Number(x.expenses)/max*100)}%`,backgroundColor:c.red,borderRadius:3}}/>
        </View>)}
      </Card>
      <Card><Text style={s.h}>Category breakdown</Text>
        {value.categoryBreakdown.length ? value.categoryBreakdown.map((x)=><View key={x.type+x.categoryName} style={s.between}><Text style={s.body}>{x.categoryName}</Text><Text style={s.muted}>{formatMoney(x.total)}</Text></View>) : <Text style={s.muted}>No categories with transactions this month.</Text>}
      </Card>
      <Card><Text style={s.h}>Loans</Text><Text style={s.body}>Outstanding borrowed · {formatMoney(value.borrowedRemaining)}</Text><Text style={s.body}>Outstanding lent · {formatMoney(value.lentRemaining)}</Text>
        <Text style={s.muted}>This month: {formatMoney(value.loanRepaidThisMonth)} paid, {formatMoney(value.loanReceivedThisMonth)} received</Text></Card>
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
  return <Sheet title={item?"Edit transaction":"Add transaction"} close={close}>
    <Message text={message}/>
    <Card>
      <Text style={s.h}>Use your voice (optional)</Text>
      <Chips options={[{key:"my-MM",label:"မြန်မာ"},{key:"en-US",label:"English"}]} value={speechLocale} onChange={setSpeechLocale}/>
      <Button label={listening?"Stop listening":"Speak transaction"} tone="secondary" onPress={()=>void beginVoice()}/>
      {!!transcript && <Text style={s.body}>{transcript}</Text>}
      {!!voiceNote && <Text style={s.muted}>{voiceNote}</Text>}
      <Text style={s.muted}>Microphone use starts only when you tap Speak. Transcription depends on your device's speech service.</Text>
    </Card>
    <Chips options={moneyOptions} value={kind} onChange={key=>{setKind(key);setCategory("");}}/>
    <Text style={s.muted}>Category</Text>
    <Chips options={categories.filter(x=>x.type===kind).map(x=>({key:x.id,label:x.name}))} value={category} onChange={setCategory}/>
    {!categories.some(x=>x.type===kind) && <Text style={s.muted}>Create an appropriate category in the Categories tab first.</Text>}
    <Field label="Amount (MMK)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad"/>
    <Field label="Description" value={description} onChangeText={setDescription} maxLength={500}/>
    <Field label={dateLabel} value={date} onChangeText={setDate} autoCapitalize="none" maxLength={10}/>
    <Button label="Save transaction" busy={busy} onPress={()=>{void act(async()=>{
      if(!category || !isValidAmount(amountNumber(amount)) || !isValidDate(date) || !description.trim()) throw new Error("Choose a category and enter a valid amount, date, and description.");
      await request(item?"/transactions/"+id(item.id):"/transactions",item?"PATCH":"POST",{categoryId:category,amount:amountNumber(amount),description:description.trim(),transactionDate:date});
      done();
    });}}/>
  </Sheet>;
}
function Transactions({expire}:{expire:Expire}) {
  const [draft,setDraft]=useState("");
  const [search,setSearch]=useState("");
  const [startDraft,setStartDraft]=useState("");
  const [endDraft,setEndDraft]=useState("");
  const [dates,setDates]=useState({start:"",end:""});
  const [type,setType]=useState<TransactionType|"all">("all");
  const [category,setCategory]=useState("");
  const [page,setPage]=useState(1);
  const [editing,setEditing]=useState<RecentTransaction|null|undefined>();
  const loader=useCallback(()=>request<TransactionListResponse>("/transactions"+query({page,limit:20,search,type,categoryId:category,startDate:dates.start,endDate:dates.end})),[page,search,type,category,dates]);
  const result=useResource(loader,expire);
  const categories=useResource(loadCategories,expire);
  const {act,busy,message,setMessage}=useAction(expire);
  return <Page busy={result.busy} refresh={()=>{void result.refresh();void categories.refresh();}}>
    <Message text={result.problem||categories.problem||message}/>
    <Button label="Add transaction" onPress={()=>setEditing(null)} busy={!categories.value}/>
    <Field label="Search transactions" value={draft} onChangeText={setDraft} returnKeyType="search" onSubmitEditing={()=>{setSearch(draft.trim());setPage(1);}}/>
    <Field label="From (YYYY-MM-DD, optional)" value={startDraft} onChangeText={setStartDraft} maxLength={10}/>
    <Field label="Until (YYYY-MM-DD, optional)" value={endDraft} onChangeText={setEndDraft} maxLength={10}/>
    <Button label="Apply search and dates" tone="secondary" onPress={()=>{
      if ((startDraft&&!isValidDate(startDraft))||(endDraft&&!isValidDate(endDraft))||(startDraft&&endDraft&&startDraft>endDraft)) {setMessage("Enter valid dates in order.");return;}
      setMessage(""); setDates({start:startDraft,end:endDraft});setSearch(draft.trim());setPage(1);
    }}/>
    <Chips options={[{key:"all",label:"All"},...moneyOptions]} value={type} onChange={key=>{setType(key);setCategory("");setPage(1);}}/>
    <Chips options={[{key:"",label:"All categories"},...(categories.value??[]).filter(x=>type==="all"||x.type===type).map(x=>({key:x.id,label:x.name}))]} value={category} onChange={key=>{setCategory(key);setPage(1);}}/>
    {result.value && !result.busy && <>
      <Text style={s.muted}>{result.value.totals.count} results · Income {formatMoney(result.value.totals.income)} · Expenses {formatMoney(result.value.totals.expense)}</Text>
      {!result.value.data.length && <Empty text="No matching transactions."/>}
      {result.value.data.map(item=><Card key={item.id}>
        <View style={s.between}><View style={{flex:1}}><Text style={s.h}>{item.description}</Text><Text style={s.muted}>{item.categoryName} · {item.transactionDate.slice(0,10)}</Text></View><Text style={{color:item.type==="expense"?c.red:c.accent,fontWeight:"700"}}>{item.type==="expense"?"−":"+"}{formatMoney(item.amount)}</Text></View>
        <View style={s.wrap}><Button label="Edit" tone="secondary" busy={!categories.value} onPress={()=>setEditing(item)}/><Button label="Delete" tone="danger" busy={busy} onPress={()=>confirm("Delete transaction?","This removes it from your account, including the website.",()=>{void act(async()=>{await request("/transactions/"+id(item.id),"DELETE");if(result.value?.data.length===1&&page>1)setPage(page-1);else void result.refresh();});})}/></View>
      </Card>)}
      {result.value.pagination.totalPages>1 && <View style={s.between}>
        {page>1 ? <Button label="Previous" tone="secondary" onPress={()=>setPage(page-1)}/> : <View/>}
        <Text style={s.muted}>{page} / {result.value.pagination.totalPages}</Text>
        {page<result.value.pagination.totalPages ? <Button label="Next" tone="secondary" onPress={()=>setPage(page+1)}/> : <View/>}
      </View>}
    </>}
    {editing!==undefined && categories.value && <TransactionForm item={editing} categories={categories.value} expire={expire} close={()=>setEditing(undefined)} done={()=>{setEditing(undefined);void result.refresh();}}/>}
  </Page>;
}

function Categories({expire}:{expire:Expire}) {
  const result=useResource(loadCategories,expire);
  const [editing,setEditing]=useState<Category|null|undefined>();
  const [name,setName]=useState("");
  const [kind,setKind]=useState<TransactionType>("expense");
  const {act,busy,message,setMessage}=useAction(expire);
  function edit(item?:Category) {setMessage("");setEditing(item??null);setName(item?.name??"");setKind(item?.type??"expense");}
  return <Page busy={result.busy} refresh={result.refresh}>
    <Message text={result.problem || (editing===undefined?message:"")}/>
    <Button label="New category" onPress={()=>edit()}/>
    {!result.busy && !result.value?.length && !result.problem && <Empty text="No categories found."/>}
    {result.value?.map(item=><Card key={item.id}>
      <Text style={s.h}>{item.name}</Text><Text style={s.muted}>{item.type==="income"?"Income":"Expense"}</Text>
      <View style={s.wrap}><Button label="Edit" tone="secondary" onPress={()=>edit(item)}/>
      <Button label="Delete" tone="danger" busy={busy} onPress={()=>confirm("Delete category?","A category used by transactions may be kept by the server.",()=>{void act(async()=>{await request("/categories/"+id(item.id),"DELETE");void result.refresh();});})}/></View>
    </Card>)}
    {editing!==undefined && <Sheet title={editing?"Edit category":"New category"} close={()=>{if(!busy){setEditing(undefined);setMessage("");}}}>
      <Message text={message}/>
      <Field label="Category name" value={name} onChangeText={setName} maxLength={64}/>
      <Chips options={moneyOptions} value={kind} onChange={setKind}/>
      <Button label="Save category" busy={busy} onPress={()=>{void act(async()=>{
        if (!name.trim()) throw new Error("Enter a category name.");
        await request(editing?"/categories/"+id(editing.id):"/categories",editing?"PATCH":"POST",{name:name.trim(),type:kind});
        setEditing(undefined);void result.refresh();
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
    <Field label="Start date (YYYY-MM-DD)" value={start} onChangeText={setStart} maxLength={10}/>
    <Field label="Due date (YYYY-MM-DD)" value={end} onChangeText={setEnd} maxLength={10}/>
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
    <Field label={dateLabel} value={date} onChangeText={setDate} maxLength={10}/>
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
  const {act,busy,message}=useAction(expire);
  return <Page busy={result.busy} refresh={result.refresh}>
    <Message text={result.problem||message}/>
    <Button label="Add loan" onPress={()=>setEditing(null)}/>
    {!result.busy&&!result.value?.data.length&&!result.problem&&<Empty text="No loans yet."/>}
    {result.value?.data.map(item=><Card key={item.id}>
      <Text style={s.h}>{item.personName}</Text>
      <Text style={s.muted}>{item.type==="lent"?"Lent":"Borrowed"} · {item.status.replace(/_/g," ")} · Due {item.dueDate}</Text>
      <Text style={s.body}>{formatMoney(item.remainingAmount)} remaining of {formatMoney(item.amount)}</Text>
      <View style={s.wrap}>
        <Button label="Payments" tone="secondary" onPress={()=>setHistory(item)}/>
        <Button label="Edit" tone="secondary" onPress={()=>setEditing(item)}/>
        <Button label="Delete" tone="danger" busy={busy} onPress={()=>confirm("Delete loan?","This removes its loan record and associated payment history from your account.",()=>{void act(async()=>{await request("/loans/"+id(item.id),"DELETE");void result.refresh();});})}/>
      </View>
    </Card>)}
    {!!result.value?.recentPayments?.length && <Card><Text style={s.h}>Recent payments</Text>
      {result.value.recentPayments.map(p=><Text key={p.id} style={s.muted}>{p.personName} · {formatMoney(p.amount)} · {p.paymentDate.slice(0,10)}</Text>)}
    </Card>}
    {editing!==undefined && <LoanForm item={editing} expire={expire} close={()=>setEditing(undefined)} done={()=>{setEditing(undefined);void result.refresh();}}/>}
    {history && <LoanHistory loan={history} expire={expire} close={()=>setHistory(undefined)} changed={()=>void result.refresh()}/>}
  </Page>;
}
function Settings({user,onUser,expire}:{user:User;onUser:(value:User|null)=>void;expire:Expire}) {
  const [name,setName]=useState(user.name);
  const [otp,setOtp]=useState("");
  const [current,setCurrent]=useState("");
  const [next,setNext]=useState("");
  const [repeat,setRepeat]=useState("");
  const [notice,setNotice]=useState("");
  const {act,busy,message}=useAction(expire);
  function run(fn:()=>Promise<void>){setNotice("");void act(fn);}
  return <Page>
    <Message text={message}/>
    {!!notice&&<Card><Text accessibilityLiveRegion="polite" style={s.body}>{notice}</Text></Card>}
    <Card><Text style={s.h}>Account</Text><Text style={s.body}>{user.email}</Text>
      <Text style={s.muted}>{user.emailVerified?"Email verified":"Email not verified"}</Text>
      <Field label="Display name" value={name} onChangeText={setName}/>
      <Button label="Save name" busy={busy} onPress={()=>run(async()=>{
        if(!name.trim())throw new Error("Enter a name.");
        await request("/auth/update-user","POST",{name:name.trim()});onUser(await session());setNotice("Name saved.");
      })}/>
    </Card>
    {!user.emailVerified&&<Card><Text style={s.h}>Verify email</Text>
      <Button label="Send verification code" busy={busy} tone="secondary" onPress={()=>run(async()=>{await request("/auth/send-my-email-otp","POST");setNotice("Verification code sent.");})}/>
      <Field label="Verification code" value={otp} onChangeText={setOtp} keyboardType="number-pad" maxLength={6}/>
      <Button label="Verify email" busy={busy} onPress={()=>run(async()=>{
        if(!/^\d{6}$/.test(otp))throw new Error("Enter the six-digit code.");
        await request("/auth/verify-my-email","POST",{otp});onUser(await session());setNotice("Email verified.");
      })}/>
    </Card>}
    <Card><Text style={s.h}>Change password</Text>
      <Field label="Current password" value={current} onChangeText={setCurrent} secureTextEntry/>
      <Field label="New password" value={next} onChangeText={setNext} secureTextEntry/>
      <Field label="Repeat new password" value={repeat} onChangeText={setRepeat} secureTextEntry/>
      <Button label="Change password" busy={busy} onPress={()=>run(async()=>{
        if(!current||next.length<8||next!==repeat)throw new Error("Enter your current password and match both new passwords (at least 8 characters).");
        await request("/auth/change-password","POST",{currentPassword:current,newPassword:next,revokeOtherSessions:true});
        setCurrent("");setNext("");setRepeat("");onUser(await session());setNotice("Password updated.");
      })}/>
    </Card>
    <Button label="Sign out" tone="secondary" busy={busy} onPress={()=>run(async()=>{await request("/auth/sign-out","POST");onUser(null);})}/>
  </Page>;
}

const tabs = [
  {key:"dashboard",label:"Overview",title:"Your overview",icon:"◉"},
  {key:"transactions",label:"Activity",title:"Transactions",icon:"⇄"},
  {key:"categories",label:"Categories",title:"Categories",icon:"▦"},
  {key:"loans",label:"Loans",title:"Loans",icon:"◇"},
  {key:"settings",label:"Settings",title:"Settings",icon:"⚙"},
] as const;
type Tab=typeof tabs[number]["key"];
function Root(){
  const [user,setUser]=useState<User|null|undefined>();
  const [issue,setIssue]=useState("");
  const [tab,setTab]=useState<Tab>("dashboard");
  const restore=useCallback(async()=>{
    setIssue("");
    try{setUser(await session());}
    catch(e){if(e instanceof ApiError&&e.status===401)setUser(null);else setIssue(errText(e));}
  },[]);
  const expire=useCallback(()=>{setTab("dashboard");setUser(null);},[]);
  function nextUser(value:User|null){ if(!value)setTab("dashboard");setUser(value); }
  useEffect(()=>{void restore();},[restore]);
  return <SafeAreaView style={s.safe}>
    <StatusBar barStyle="dark-content"/>
    {user===undefined ? <Page>
      <Text style={s.brand}>MYFINANCE</Text>
      <Text style={s.title}>Opening your account</Text>
      {issue ? <><Message text={issue}/><Button label="Try again" onPress={restore}/></> : <ActivityIndicator color={c.accent}/>}
    </Page> : !user ? <Login onSuccess={nextUser}/> : <>
      <View style={s.top}><Text style={s.brand}>MYFINANCE / {user.name.trim().split(/\s+/)[0]||"ACCOUNT"}</Text><Text style={s.title}>{tabs.find(x=>x.key===tab)?.title}</Text></View>
      {tab==="dashboard"&&<Dashboard expire={expire}/>}
      {tab==="transactions"&&<Transactions expire={expire}/>}
      {tab==="categories"&&<Categories expire={expire}/>}
      {tab==="loans"&&<Loans expire={expire}/>}
      {tab==="settings"&&<Settings user={user} onUser={nextUser} expire={expire}/>}
      <View style={s.nav}>{tabs.map(item=><Pressable key={item.key} accessibilityRole="tab" accessibilityState={{selected:item.key===tab}}
        aria-label={item.label} style={{flex:1,alignItems:"center",justifyContent:"center",minHeight:53,gap:2}}
        onPress={()=>setTab(item.key)}>
        <Text style={{fontSize:17,color:item.key===tab?c.accent:c.muted}}>{item.icon}</Text>
        <Text numberOfLines={1} style={{fontSize:10,fontWeight:item.key===tab?"800":"600",color:item.key===tab?c.accent:c.muted}}>{item.label}</Text>
      </Pressable>)}</View>
    </>}
  </SafeAreaView>;
}
export default function App(){return <SafeAreaProvider><Root/></SafeAreaProvider>;}
