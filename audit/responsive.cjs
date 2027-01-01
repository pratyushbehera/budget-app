// Run with Playwright and Chromium against the local production preview.
const { chromium } = require("playwright");
const origin = "http://127.0.0.1:4173";
const users = ["Alex","Rahul","Priya"].map((firstName,i) => ({
  firstName, _id:String(i+1).padStart(24,"0"),email:firstName+"@example.test",isVerified:true
}));
const group = {
  _id:"000000000000000000000004",name:"Goa Trip",createdBy:users[0]._id,
  members:users.map(userId => ({userId,email:userId.email,status:"accepted"}))
};
const invite = {
  _id:"000000000000000000000006",name:"Flat 4B",description:"Rent and groceries",createdBy:users[1]._id,
  members:[{userId:users[1]._id,email:users[1].email,status:"accepted"},{userId:users[0]._id,email:users[0].email,status:"pending"}]
};
const fixtures = {
  "/api/auth/me":users[0],
  "/api/categories":[{_id:"000000000000000000000005",name:"Dinner",type:"Expense",group:"Wants"}],
  "/api/v1/goals":{goals:[
    {_id:"goal1",name:"A long family holiday in Japan and Korea",targetPaise:35000000,dueMonth:"2027-08",savedPaise:8750050},
    {_id:"goal2",name:"Laptop",targetPaise:9000000,savedPaise:9000000},
    {_id:"goal3",name:"Emergency fund",targetPaise:5000000,dueMonth:"2026-08",savedPaise:0}]},
  "/api/v1/goals/goal1/contributions":{contributions:Array.from({length:8},(_,i)=>({_id:"c"+i,date:"2026-08-0"+(8-i),amountPaise:1093756,
    move:i?undefined:{from:"bank",to:"cash"}}))},
  "/api/groups":[group,invite],
  "/api/groups/balances":{review:[{groupId:"g9",name:"Old flat"}],people:[
    {id:"p1",name:"Rahul",netPaise:-30000,groups:[{groupId:"000000000000000000000004",name:"Goa Trip",deltaPaise:-50000},{groupId:"g2",name:"Office lunches with a long name",deltaPaise:20000}]},
    {id:"p2",name:"Priya",netPaise:125000,groups:[{groupId:"000000000000000000000004",name:"Goa Trip",deltaPaise:125000}]}]},
  ["/api/groups/"+group._id]:group,
  ["/api/groups/"+group._id+"/join-link"]:{link:{token:"a".repeat(24),expiresAt:"2026-09-11T10:00:00Z"}},
  ["/api/groups/"+group._id+"/email"]:{name:group.name,on:true},
  ["/api/groups/"+group._id+"/activity"]:[
    {_id:"a1",type:"transaction",actorId:users[0],data:{amount:1500},createdAt:"2026-09-04T10:00:00Z"},
    {_id:"a2",type:"invite",actorId:users[1],data:{email:"a.very.long.address.for.wrapping@example.test"},createdAt:"2026-09-03T10:00:00Z"},
    {_id:"a3",type:"settle",actorId:null,data:{amount:300.5},createdAt:"2026-09-02T10:00:00Z"}],
  "/api/notifications":[
    {_id:"n1",type:"Reminder",title:"Rent is due",message:"₹18,000 due tomorrow",isRead:false,createdAt:"2026-09-04T10:00:00Z"},
    {_id:"n2",type:"Group",title:"Expense added",message:"Rahul added ₹1,500 to Goa Trip",isRead:false,createdAt:"2026-09-03T10:00:00Z"},
    {_id:"n3",type:"Insight",title:"Weekly insight",message:"You spent ₹850 on eating out",isRead:true,createdAt:"2026-09-02T10:00:00Z"}],
  ["/api/groups/"+group._id+"/summary"]:{rawBalances:{},settlements:[],totalPaid:[]},
  "/api/v1/accounts/repayments":{more:false,repayments:[{_id:"p1",id:"p1",date:"2026-09-02",groupId:group._id,groupName:"Trip",
    person:"Riya",deltaPaise:30050,accountId:null,accounts:["bank"],canReverse:false}]}
};
const assert = require("node:assert/strict");
const cats = ["Eating out","Travel","Shopping","Salary"].map((name,i)=>({
  _id:"cat"+i,name,type:i===3?"Income":"Expense",group:"Needs",
}));
Object.assign(fixtures,{
  "/api/categories":cats,
  "/api/v1/accounts":{accounts:[
    {_id:"bank",type:"bank",name:"HDFC Bank",balancePaise:4704500,openingPaise:500000,isDefault:true},
    {_id:"cash",type:"cash",name:"Cash",balancePaise:225500,openingPaise:250000},
    {_id:"bank2",type:"bank",name:"State Bank of India Joint Account",balancePaise:1284505000,openingPaise:0,
      goal:{name:"Holiday",targetPaise:2000000000,dueMonth:"2027-06"}},
    {_id:"bank3",type:"bank",name:"ICICI Salary",balancePaise:982300,openingPaise:0},
    ...[["HDFC Regalia",0,"2026-09-20"],["Axis Ace",1890000,"2026-09-20"],["SBI Cashback Credit Card",125000,"2026-09-01"],["Amazon Pay",5000,"2026-09-25"]]
      .map(([name,billPaise,dueDate],i)=>({_id:"card"+i,type:"card",name,balancePaise:-2345000,openingPaise:0,card:{statementDay:31,dueDay:20},
        bill:{billPaise,dueDate,overdue:dueDate<"2026-09-04",closedOn:"2026-08-31",nextCloseOn:"2026-09-30"}}))
  ]},
  "/api/dashboard":{overview:{totalExpense:23200,totalIncome:65000,savings:41800,topCategory:"Eating out"},
    categoryPlanUsage:{"Eating out":{plannedAmount:20000,spentAmount:850},Travel:{plannedAmount:10000,spentAmount:20245},
      Shopping:{plannedAmount:10000,spentAmount:2105}},
    monthlyTrend:{labels:Array.from({length:12},(_,i)=>new Date(2025,9+i,1).toLocaleString("en-US",{month:"short",year:"2-digit"})),
      income:[0,0,0,0,0,0,62000,62000,65000,65000,0,65000],spend:[0,0,0,0,0,0,41000,58000,39500,71000,1200,23200]}},
  "/api/recurring-instances":[{_id:"due1",status:"pending",title:"Rent",amount:18000,dueDate:"2026-09-01"},
    {_id:"due2",status:"pending",title:"Music plan",amount:199,dueDate:"2026-09-03"}],
  "/api/v1/bills":{today:"2026-09-04",items:[{ruleId:"r1",title:"Internet",paise:99900,dueDate:"2026-09-12",frequency:"monthly"}]},
  "/api/recurring-rules":[{_id:"r1",title:"Internet",amount:999,frequency:"monthly",isActive:true},
    {_id:"r2",title:"Old gym membership",amount:1500,frequency:"monthly",isActive:false}],
  ["/api/groups/"+group._id+"/transactions"]:Array.from({length:23},(_,i)=>({id:"g"+i,date:"2026-09-01",notes:"Shared expense "+(i+1),
    amount:300,paidBy:users[0]._id,splitDetails:users.map(u=>({userId:u._id,email:u.email,shareAmount:100}))})),
  "/api/plans":{"Eating out":20000,Travel:10000,Shopping:10000},
  "/api/transactions":[...["Dinner at Olive","Cab","Salary","Groceries","Train"].map((notes,i)=>({
    id:String(i),_id:String(i),date:"2026-09-04",notes,categoryId:cats[[0,1,3,2,1][i]]._id,
    category:cats[[0,1,3,2,1][i]].name,accountId:i===1?"cash":"bank",amount:[850,245,65000,2105,20000][i],
  })),{id:"shared",_id:"shared",date:"2026-09-03",notes:"Hotel in Goa",category:"Group expense",groupId:group._id,paidBy:users[0]._id,
    canEdit:true,amount:300,groupAmount:900,splitDetails:users.map((u,i)=>({userId:u._id,email:u.email,shareAmount:[300,400,200][i]}))},
  ...Array.from({length:40},(_,i)=>({id:"old"+i,_id:"old"+i,date:"2026-09-02",notes:"Older purchase "+(i+1),categoryId:"cat2",category:"Shopping",amount:10}))],
});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||"/usr/bin/chromium"});
 try {
  let page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  page.setDefaultTimeout(7000);
  await page.addInitScript(()=>{localStorage.setItem("auth-token","test");localStorage.setItem("app-theme","dark");});
  const errors=[];
  page.on("pageerror",e=>{console.error(e.message);errors.push(e.message)});
  const writes=[],changes=[],removed=[];
  let review=null;
  await page.route("**/*",route=>{
    const req=route.request(), url=new URL(req.url());
    if(url.origin!==origin)return route.abort();
    if(!url.pathname.startsWith("/api/"))return route.continue();
    const read=/^\/api\/notifications\/(?:(n\d)\/read|read-all)$/.exec(url.pathname);
    if(read)for(const item of fixtures["/api/notifications"])if(!read[1]||item._id===read[1])item.isRead=true;
    if(url.pathname==="/api/v1/push")return route.fulfill({json:{publicKey:null}});
    if(req.method()==="DELETE"&&url.pathname.startsWith("/api/notifications")){
      const id=url.pathname.split("/")[3];
      removed.push(id||url.searchParams.get("until"));
      fixtures["/api/notifications"]=fixtures["/api/notifications"].filter(item=>id&&item._id!==id);
      return route.fulfill({json:{}});
    }
    if(url.pathname==="/api/groups/invites/accept"){
      const {groupId,reject}=req.postDataJSON();
      assert.deepEqual([groupId,reject],[invite._id,true]);
      fixtures["/api/groups"]=[group];
      return route.fulfill({json:{}});
    }
    if(review&&url.pathname.endsWith("/summary"))return route.fulfill({status:409,json:{message:"Review",review}});
    if(/transactions\/.+/.test(url.pathname)&&["PUT","DELETE"].includes(req.method())||/recurring-(rules|instances)\/.+/.test(url.pathname))
      changes.push([req.method(),url.pathname.replace("/api/",""),req.postDataJSON()]);
    else if(req.method()==="POST")writes.push(req.postDataJSON());
    return route.fulfill({json:fixtures[url.pathname]||[]});
  });
  const click=name=>page.getByRole("button",{name,exact:true}).click();
  const capture=async name=>{
    if(process.env.CAPTURE)await page.screenshot({path:process.env.CAPTURE+"/"+name+".png"});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+" overflow");
  };
  await page.clock.setFixedTime(new Date(2026,8,4,9));
  await page.goto(origin+"/dashboard");
  await page.getByText("₹16,800",{exact:true}).waitFor();
  await page.getByText("Dinner at Olive").waitFor();
  await page.locator(".hero [data-sky=sun]").waitFor();
  await page.getByText("1 pending group invite").waitFor();
  await capture("AppHome");
  await page.locator(".panel").filter({hasText:"Bills & subscriptions"}).waitFor();
  await page.locator(".panel").filter({hasText:"Payments to approve"}).waitFor();
  const gap=await page.evaluate(()=>{
    const box=text=>[...document.querySelectorAll(".panel")].find(el=>el.textContent.includes(text)).getBoundingClientRect();
    return [box("Payments to approve").top-box("Bills & subscriptions").bottom,box("pending group invite").top-box("Payments to approve").bottom];
  });
  assert.deepEqual(gap,[16,16]);
  await page.getByText("Budget and savings",{exact:true}).click();
  await page.getByText("₹10,245 over",{exact:true}).waitFor();
  await page.getByText("₹6,000 overspent",{exact:true}).waitFor();
  if(process.env.CAPTURE)await page.screenshot({path:process.env.CAPTURE+"/HomeFull.png",fullPage:true});
  await click("Approve Music plan");
  await page.getByText("Payment added",{exact:true}).waitFor();
  assert.deepEqual(changes.pop(),["POST","recurring-instances/due2/approve",{amount:199,date:"2026-09-03"}]);
  await page.clock.setFixedTime(new Date(2026,8,4,18));
  await page.reload();
  await page.locator(".hero [data-sky=moon]").waitFor();
  await capture("AppHomeEvening");
  await page.clock.setFixedTime(new Date(2026,8,5,6));
  await page.reload();
  await page.locator(".hero [data-sky=sun]").waitFor();
  await click("Switch theme");
  await capture("AppLight");
  await click("Switch theme");
  for(const width of [320,360,430,768,900,1200,1201,1280]){
    await page.setViewportSize({width,height:800});
    const dock=await page.locator("nav[aria-label=Main]").boundingBox();
    assert.equal(dock.y<100,width>=900);
    const actions=await page.locator(".fp-header-actions").boundingBox();
    assert.ok(actions.x>=0&&actions.x+actions.width<=width,"Header actions leave the screen at "+width);
    if(width>=900)assert.ok(actions.x>=dock.x+dock.width,"Header actions overlap navigation at "+width);
    assert.ok(await page.locator(".fp-header h1").evaluate(el=>el.scrollWidth<=el.clientWidth),"Name truncated at "+width);
    await capture("App"+width);
  }
  // Long lists stay short on Home. Cards with the nearest unpaid bill come first.
  const listed=()=>page.locator(".accounts .fp-account>span").evaluateAll(items=>items.map(el=>el.firstChild.textContent));
  const cards=["SBI Cashback Credit Card","Axis Ace","Amazon Pay"];
  assert.deepEqual(await listed(),["HDFC Bank","Cash","State Bank of India Joint Account",...cards]);
  await page.locator(".accounts").nth(1).getByRole("button",{name:"Show 1 more"}).click();
  assert.equal((await listed()).length,7);
  await click("Add");
  await page.locator("#amount").fill("450");
  await capture("AppDesktopEntry");
  await page.setViewportSize({width:390,height:844});
  await capture("AppEntry");
  await click("Save expense");
  await page.locator("dialog").waitFor({state:"hidden"});
  assert.equal(writes[0].accountId,"bank");
  assert.equal(writes[0].amount,450);
  await page.getByText("Transaction saved", {exact:true}).first().waitFor({state:"hidden",timeout:15000});
  await click("Menu");
  assert.equal(await page.getByRole("dialog").getByText("Notifications").count(),0);
  await click("Close");
  const badge=page.locator(".fp-badge");
  assert.match(await badge.innerText(),/^2/);
  await click("Notifications");
  await page.getByRole("dialog",{name:"Notifications"}).getByText("Rent is due").waitFor();
  await capture("AppNotifications");
  await click("Mark as read: Rent is due");
  await page.waitForFunction(()=>/^1/.test(document.querySelector(".fp-badge")?.textContent));
  await click("Mark all read");
  await badge.waitFor({state:"detached"});
  await click("Remove: Rent is due");
  await page.getByText("Rent is due").waitFor({state:"detached"});
  await click("Clear all");
  await capture("AppNotificationsClear");
  await click("Cancel");
  await page.getByText("Expense added").waitFor();
  await click("Clear all");
  await click("Clear all");
  await page.getByText("You’re all caught up.").waitFor();
  assert.deepEqual(removed,["n1","2026-09-03T10:00:00Z"]);
  await click("Close");
  await click("Activity");
  await page.getByPlaceholder("Search history...").waitFor();
  await capture("AppActivity");
  assert.equal(await page.locator(".activity .row").count(),20);
  await click("Show 26 more");
  assert.equal(await page.locator(".activity .row").count(),46);
  await click("Show less");
  await page.getByPlaceholder("Search history...").fill("older");
  await page.getByText("20 of 40 transactions").waitFor();
  await click("Clear filters");
  await click("Recurring");
  const rules=page.getByRole("dialog",{name:"Recurring transactions"});
  await rules.getByText("Old gym membership").waitFor();
  await capture("AppRecurring");
  await click("Stop Internet");
  await capture("AppRecurringStop");
  await click("Stop");
  await page.getByText("Recurring stopped",{exact:true}).waitFor();
  await click("Delete Old gym membership");
  await click("Delete");
  await page.getByText("Recurring deleted",{exact:true}).waitFor();
  assert.deepEqual(changes.splice(0).map(c=>c.slice(0,2)),[["POST","recurring-rules/r1/stop"],["DELETE","recurring-rules/r2"]]);
  await rules.getByRole("button",{name:"Close"}).click();
  const open=async(text,action)=>{await page.locator(".activity .row").filter({hasText:text}).click();await click(action);};
  await open("Dinner at Olive","Edit transaction");
  await capture("AppEdit");
  await page.locator("#edit-amount").fill("0");
  assert.ok(await page.getByRole("button",{name:"Save changes"}).isDisabled());
  await page.locator("#edit-amount").fill("900.5");
  await click("Save changes");
  await page.locator("dialog").waitFor({state:"hidden"});
  assert.deepEqual(changes.pop(),["PUT","transactions/0",{date:"2026-09-04",categoryId:"cat0",category:"Eating out",amount:900.5,notes:"Dinner at Olive"}]);
  await open("Hotel in Goa","Edit transaction");
  assert.equal(await page.getByLabel("Split method").inputValue(),"exact");
  await capture("AppEditGroup");
  await page.getByLabel("Rahul exact").fill("350");
  await page.getByText("Shares must match the amount.").waitFor();
  assert.ok(await page.getByRole("button",{name:"Save changes"}).isDisabled());
  await page.getByLabel("Priya exact").fill("250");
  await page.getByRole("combobox",{name:"Account"}).selectOption("cash");
  await click("Save changes");
  await page.locator("dialog").waitFor({state:"hidden"});
  const [,,shared]=changes.pop();
  assert.deepEqual([shared.groupId,shared.paidBy,shared.accountId,shared.splitDetails.map(s=>s.shareAmount)],[group._id,users[0]._id,"cash",[300,350,250]]);
  await open("Hotel in Goa","Delete transaction");
  await page.getByText(/entire ₹900 expense/).waitFor();
  await capture("AppDelete");
  await click("Delete");
  await page.locator("dialog").waitFor({state:"hidden"});
  assert.deepEqual(changes.pop().slice(0,2),["DELETE","transactions/shared"]);
  await click("Menu");
  await click("Profile");
  await page.getByRole("heading",{name:"Settings"}).waitFor();
  await page.locator(".accounts .fp-account").nth(7).waitFor();
  for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:844});
    await capture("Profile"+width);
  }
  await page.setViewportSize({width:390,height:844});
  await click("Plan");
  await page.getByText("Budget Plan",{exact:true}).first().waitFor();
  await capture("AppPlan");
  await page.getByRole("link",{name:/^Goals/}).click();
  for(const width of [320,1280,390]){
    await page.setViewportSize({width,height:844});
    await page.getByRole("heading",{name:"Goals"}).waitFor();
    await page.getByText("Deadline passed · Choose a new month").waitFor();
    await capture("AppGoals"+width);
    await page.locator(".fp-goal-list button").first().click();
    await page.getByText("5 of 8 contributions").waitFor();
    for(const open of [null,"Add money","Edit goal","Delete goal"]){
      if(open)await click(open);
      assert.ok(await page.locator("dialog").last().evaluate(el=>el.scrollWidth<=el.clientWidth),(open||"Goal")+" sheet overflows at "+width);
      await capture("AppGoal"+(open||"").replace(" ","")+width);
      if(open)await page.locator("dialog").last().getByRole("button",{name:"Close"}).click();
    }
    await click("Close");
  }
  await click("Switch theme");
  await capture("AppGoalsLight");
  await click("Switch theme");
  await click("Groups");
  await page.getByText("Money Groups").waitFor();
  await page.getByText("Flat 4B").waitFor();
  await capture("AppInvite");
  const [decline,accept]=await Promise.all(["Decline","Accept"].map(name=>page.getByRole("button",{name,exact:true}).boundingBox()));
  assert.ok(Math.abs(decline.y-accept.y)<2,"Invite actions misaligned");
  await click("Decline");
  await page.getByText("Flat 4B").waitFor({state:"detached"});
  await capture("AppGroups");
  for(const width of [320,1280,390]){
    await page.setViewportSize({width,height:844});
    await page.getByRole("region",{name:"Balances with people"}).getByRole("button").filter({hasText:"Rahul"}).click();
    const sheet=page.getByRole("dialog",{name:"You and Rahul"});
    await sheet.getByText("You pay Rahul",{exact:true}).waitFor();
    assert.ok(await sheet.evaluate(el=>el.scrollWidth<=el.clientWidth),"Settle sheet overflows");
    await capture("AppSettleAll"+width);
    await click("Close");
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  await click("Joined");
  await page.getByText("You haven't joined any groups yet.").waitFor();
  await click("Switch theme");
  await capture("AppGroupsJoined");
  await click("Switch theme");
  await page.goto(origin+"/groups/"+group._id);
  await page.getByText("Goa Trip",{exact:true}).first().waitFor();
  await page.getByText("5 of 23 expenses").waitFor();
  await click("Show 10 more");
  await page.getByText("15 of 23 expenses").waitFor();
  await click("Show less");
  await capture("AppGroup");
  for(const width of [320,1280,390]){
    await page.setViewportSize({width,height:844});
    for(const button of await page.locator(".fp-actions button").all())
      assert.ok(await button.evaluate(el=>el.scrollWidth<=el.clientWidth),"Group action overflows at "+width);
    await click("QR code");
    const sheet=page.getByRole("dialog",{name:"Join with a QR code"});
    const code=await sheet.getByRole("img",{name:/^QR code/}).boundingBox();
    assert.ok(code.width>220&&Math.abs(code.width-code.height)<2,"QR code too small to scan: "+JSON.stringify(code));
    assert.ok(await sheet.evaluate(el=>el.scrollWidth<=el.clientWidth),"QR sheet overflows");
    await capture("AppJoinCode"+width);
    await click("Close");
  }
  await page.getByText("Group history",{exact:true}).click();
  await page.getByText("You added an expense of ₹1,500").waitFor();
  await page.getByText("Former member settled ₹300.5").scrollIntoViewIfNeeded();
  await capture("AppGroupHistory");
  await click("Add");
  await page.locator("#amount").fill("100");
  await page.locator("select[name=paidBy]").selectOption(users[1]._id);
  await page.getByText("₹33.34",{exact:true}).waitFor();
  await capture("AppGroupEntry");
  await click("Save expense");
  await page.locator("dialog").waitFor({state:"hidden"});
  assert.equal(writes[1].paidBy,users[1]._id);
  assert.equal(writes[1].accountId,undefined);
  assert.deepEqual(writes[1].splitDetails.map(s=>s.shareAmount),[33.34,33.33,33.33]);
  review=[{id:"x",date:"2026-08-01",notes:"Hotel",amount:900,allocated:600,payer:"Rahul"}];
  await page.reload();
  await page.getByText("Balance on hold").waitFor({timeout:15000});
  await page.getByText("Shares add up to ₹600").waitFor();
  await capture("AppGroupReview");
  const status=async(name,title)=>{
    for(const [theme,width] of [["dark",390],["light",390],["light",320],["dark",1280]]){
      await page.setViewportSize({width,height:844});
      await page.evaluate(value=>localStorage.setItem("app-theme",value),theme);
      await page.reload();
      await page.getByRole("heading",{name:title}).waitFor({timeout:15000});
      assert.equal(await page.locator(".fp-status").evaluate(el=>getComputedStyle(el).backgroundColor),
        theme==="dark"?"rgb(16, 19, 19)":"rgb(244, 246, 244)",name+" ignores the "+theme+" theme");
      await capture(name+theme+width);
    }
  };
  // addInitScript resets the theme on every load, so these pages use their own context.
  page=await (await browser.newContext({serviceWorkers:"block",reducedMotion:"reduce"})).newPage();
  page.setDefaultTimeout(7000);
  page.on("pageerror",e=>errors.push(e.message));
  let accountFails=false;
  await page.route("**/*",route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin||/\/assets\/CategoryPage-.*\.js$/.test(url.pathname))return route.abort();
    if(!url.pathname.startsWith("/api/"))return route.continue();
    if(accountFails&&url.pathname==="/api/auth/me")return route.fulfill({status:500,json:{message:"Down"}});
    return route.fulfill({json:fixtures[url.pathname]||[]});
  });
  await page.goto(origin+"/no-such-page");
  await page.evaluate(()=>localStorage.setItem("auth-token","test"));
  await status("NotFound","Page not found");
  await page.getByRole("link",{name:"Go to Home"}).click();
  await page.waitForURL(origin+"/dashboard");
  await page.goto(origin+"/categories");
  await status("Crash","Something went wrong");
  await page.getByRole("link",{name:"Go to Home"}).click();
  await page.getByText("Hi, Alex").waitFor();
  accountFails=true;
  await status("AccountError","Couldn’t load your account");
  accountFails=false;
  await click("Try again");
  await page.getByText("Hi, Alex").waitFor();
  await page.goto(origin+"/ai-chat");
  await page.waitForURL(origin+"/chat");
  await page.getByRole("button",{name:"Which bills are due?"}).waitFor();
  await capture("Chat");
  await page.evaluate(()=>localStorage.removeItem("auth-token"));
  const sent=[];
  page.on("request",req=>{if(req.method()==="POST")sent.push([new URL(req.url()).pathname,req.postDataJSON()]);});
  await page.route("**/api/auth/signup",route=>route.fulfill({status:201,json:{message:"Account created. Please verify your email."}}));
  await page.goto(origin+"/#join=new%2Btrip%40example.test");
  await page.getByText("Your group invitation is linked to it.").waitFor();
  assert.equal(await page.locator("#email:visible").inputValue(),"new+trip@example.test");
  await capture("InvitedSignup");
  await page.goto("about:blank");
  await page.goto(origin+"/");
  await page.getByRole("button",{name:"Create account",exact:true}).click();
  for(const [id,value] of [["name","Alex Roy"],["email","alex@example.test"],["password","secret1"],["confirmPassword","secret1"]])
    await page.locator("#"+id+":visible").fill(value);
  await click("Sign up");
  await page.waitForURL(origin+"/verify-email");
  await page.getByText("Account created",{exact:true}).waitFor();
  assert.equal(await page.getByLabel("Email").inputValue(),"alex@example.test");
  assert.deepEqual(sent.map(([path])=>path),["/api/auth/signup"],"Sign-up already sent the code");
  sent.length=0;
  await page.evaluate(()=>history.replaceState(null,""));
  await page.goto(origin+"/verify-email");
  await page.getByLabel("Email").pressSequentially("alex@example.test");
  await page.getByLabel("Verification code").pressSequentially("12 34-567");
  assert.equal(await page.getByLabel("Verification code").inputValue(),"123456");
  assert.deepEqual(sent,[],"Typing an email must not request a code");
  await capture("VerifyEmail");
  await click("Send a new code");
  await page.getByText("OTP Sent",{exact:true}).waitFor();
  assert.deepEqual(sent.pop(),["/api/auth/resend-email-otp",{email:"alex@example.test"}]);
  await page.route("**/api/auth/resend-email-otp",route=>route.fulfill({status:502,json:{message:"Email is down"}}));
  await page.evaluate(()=>history.replaceState({usr:{email:"alex@example.test"},key:"k",idx:0},""));
  await page.reload();
  await page.getByText("Code not sent",{exact:true}).waitFor();
  await page.getByText("Email is down",{exact:true}).waitFor();
  assert.equal(sent.length,1,"The automatic code request runs once");
  sent.pop();
  await page.goto(origin+"/reset-password/sample");
  await page.locator("#password").fill("secret1");
  await page.locator("#confirmPassword").fill("secret1");
  await capture("ResetPassword");
  await click("Update password");
  await page.getByText("Taking you to sign in…").waitFor();
  assert.deepEqual(sent.pop(),["/api/auth/reset-password",{token:"sample",password:"secret1"}]);
  await page.waitForURL(origin+"/");
  assert.deepEqual(errors,[]);
  console.log("PASS responsive dashboard, themes, menu, routes and personal/group requests");
 }finally{await browser.close();}
})();
