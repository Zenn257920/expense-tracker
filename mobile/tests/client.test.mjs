import test from "node:test";
import assert from "node:assert/strict";
import { ApiError, apiOrigin, query, request, session, signIn } from "../src/api.ts";
import { parseVoiceTransaction } from "../../src/lib/parse-voice-transaction.ts";

test("encodes filters without leaking unused values",()=>{
  assert.equal(query({page:2,search:"tea & coffee",categoryId:"",endDate:undefined}),"?page=2&search=tea%20%26%20coffee");
});
test("uses the fixed API origin, same-origin write metadata, and native cookie mode",async t=>{
  const mock=t.mock.method(globalThis,"fetch",async()=>new Response(JSON.stringify({success:true}),{status:201}));
  await request("/transactions","POST",{categoryId:"mock",amount:200,description:"Tea",transactionDate:"2026-01-01"});
  const [url,init]=mock.mock.calls[0].arguments;
  assert.equal(url,apiOrigin+"/api/transactions");
  assert.equal(init.credentials,"include");
  assert.equal(init.headers.Origin,apiOrigin);
  assert.equal(init.headers["Content-Type"],"application/json");
  assert.equal(JSON.parse(init.body).categoryId,"mock");
  await assert.rejects(()=>request("//third-party.invalid/path"),/Invalid API path/);
  assert.equal(mock.mock.calls.length,1);
});
test("sign-in checks that authenticated session is actually available and does not use body token",async t=>{
  const user={id:"test-user",name:"Fixture",email:"test@example.invalid",emailVerified:true};
  const mock=t.mock.method(globalThis,"fetch",async url=>new Response(JSON.stringify(
    url.endsWith("/auth/get-session")?{user}:{token:"fake-fixture-token"}),{status:200}));
  assert.deepEqual(await signIn(" test@example.invalid ","test-fixture-secret"),user);
  assert.equal(mock.mock.calls[0].arguments[0],apiOrigin+"/api/auth/sign-in/email");
  assert.equal(mock.mock.calls[1].arguments[0],apiOrigin+"/api/auth/get-session");
  assert.equal(mock.mock.calls[1].arguments[1].headers.Authorization,undefined);
  assert.equal(JSON.parse(mock.mock.calls[0].arguments[1].body).rememberMe,true);
});
test("unauthenticated session and API errors are handled independently",async t=>{
  t.mock.method(globalThis,"fetch",async url=>new Response(
    url.endsWith("/auth/get-session")?"null":JSON.stringify({message:"Unauthorized"}),
    {status:url.endsWith("/auth/get-session")?200:401}));
  assert.equal(await session(),null);
  await assert.rejects(()=>request("/dashboard/summary"),error=>error instanceof ApiError&&error.status===401);
  await assert.rejects(()=>signIn("test@example.invalid","mock"),error=>error instanceof ApiError&&error.status===401);
});
test("voice transcript uses the existing parser without creating a finance record",()=>{
  const categories=[{id:"food",type:"expense",name:"Food"},{id:"transport",type:"expense",name:"Transport"}];
  const now=new Date("2026-12-04T10:00:00Z");
  const en=parseVoiceTransaction("Spent 5000 on lunch",categories,now);
  const my=parseVoiceTransaction("တက္ကစီ တစ်သောင်း ပေးတယ် မနေ့က",categories,now);
  assert.equal(en.amount,5000);
  assert.equal(en.categoryId,"food");
  assert.equal(my.amount,10000);
  assert.equal(my.categoryId,"transport");
  assert.equal(my.transactionDate,"2026-12-03");
});
