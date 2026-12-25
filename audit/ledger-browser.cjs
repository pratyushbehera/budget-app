// Optional browser leg of accounts.integration.cjs. Uses only its temporary database.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { Plan, Transaction } = require("../server/models/Budget");
const Category = require("../server/models/Category");
const Group = require("../server/models/Group");

module.exports = async function checkBrowser({ app, server, token, user, friends }) {
  process.env.EMAIL_PROVIDER = "brevo";
  for (const [path, name] of Object.entries({
    auth:"auth", categories:"category", plans:"plan", groups:"group",
  })) app.use("/api/"+path, require("../server/routes/"+name+"Routes"));
  await Category.create({name:"Food",type:"Expense",group:"Needs",userId:user.id});
  await Plan.create({userId:user.id,data:{Food:1000}});
  const group = await Group.create({name:"Road trip",createdBy:user.id,
    members:[user,...friends].map(u=>({userId:u.id,email:u.email,status:"accepted"}))});
  const origin = "http://127.0.0.1:4173";
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM||"/usr/bin/chromium"});
  try {
    const page = await browser.newPage({viewport:{width:360,height:740},serviceWorkers:"block"});
    page.setDefaultTimeout(30000);
    await page.addInitScript(value=>localStorage.setItem("auth-token",value),token);
    await page.route("**/*",async route=>{
      const url=new URL(route.request().url());
      if (url.origin!==origin) return route.abort();
      if (!url.pathname.startsWith("/api/")) return route.continue();
      url.port=String(server.address().port);
      const response=await route.fetch({url:url.href});
      await route.fulfill({response});
    });
    const click = name=>page.getByRole("button",{name,exact:true}).click();
    const expectText = text=>page.getByText(text,{exact:true}).first().waitFor();
    await page.goto(origin+"/dashboard");
    await expectText("₹1,000");
    await click("Add account");
    await page.getByLabel("Account name").fill("Daily cash");
    await page.getByLabel("Opening balance").fill("500");
    await click("Create account");
    await expectText("Daily cash");
    await click("Add");
    await page.locator("#amount").fill("20.25");
    await click("Save expense");
    await expectText("₹479.75");
    await expectText("₹979.75");
    await page.goto(origin+"/groups/"+group.id);
    await expectText("Road trip");
    await click("Add");
    await page.locator("#amount").fill("100");
    await page.locator("select[name=paidBy]").selectOption(friends[0].id);
    await click("Save expense");
    await expectText("You owe");
    await click("Home");
    await expectText("₹946.41");
    await page.reload();
    await expectText("₹946.41");
    await expectText("₹479.75");
    assert.equal(await Transaction.countDocuments({userId:user.id}),2);
    await click("Add account");
    await page.getByLabel("Account name").fill("Reserve");
    await click("Create account");
    const reserve = page.locator(".accounts button").filter({hasText:"Reserve"});
    await reserve.click();
    await page.getByLabel("Savings goal").check();
    await page.getByLabel("Goal name").fill("Holiday");
    await page.getByLabel("Target").fill("100");
    await click("Save changes");
    await reserve.getByRole("progressbar", {name:"Holiday"}).waitFor();
    assert.match(await reserve.innerText(), /₹100 to go/i);
    await click("Transfer");
    await page.getByLabel("Amount (₹)").fill("100");
    if(process.env.CAPTURE) await page.screenshot({path:process.env.CAPTURE+"/Transfer.png"});
    await click("Record transfer");
    await page.getByText(/Goal reached/i).first().waitFor();
    await page.reload();
    await page.getByText(/Goal reached/i).first().waitFor();
    await expectText("₹379.75");
    await expectText("₹946.41");
    if(process.env.CAPTURE) await page.screenshot({path:process.env.CAPTURE+"/Savings.png",fullPage:true});
    await click("Transfer");
    await click("Transfer history");
    page.once("dialog", dialog=>dialog.accept());
    await click("Reverse transfer");
    await expectText("₹479.75");
    await reserve.getByRole("progressbar", {name:"Holiday"}).waitFor();
    assert.match(await reserve.innerText(), /₹100 to go/i);
    await expectText("₹946.41");
    await reserve.click();
    await click("Make default");
    await page.locator("dialog").waitFor({state:"hidden"});
    await reserve.click();
    await expectText("Default account");
    await click("Close");
    const report = page.locator("details").filter({hasText:"Monthly report"}).first();
    await report.locator("summary").first().click();
    await click("Carry over ₹1,000");
    await expectText("₹1,946.41");
    await page.reload();
    await expectText("₹1,946.41");
    await report.locator("summary").first().click();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    if (process.env.CAPTURE) {
      await page.setViewportSize({width:360,height:1200});
      await report.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
      await report.screenshot({path:process.env.CAPTURE+"/MonthReport.png"});
      await page.setViewportSize({width:1280,height:1000});
      await report.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
      await report.screenshot({path:process.env.CAPTURE+"/DesktopReport.png"});
      await page.setViewportSize({width:360,height:740});
    }
    await click("Remove rollover");
    await expectText("₹946.41");
    console.log("PASS monthly report and rollover after reload");
    console.log("PASS transfer, goal, reversal and default account");
    console.log("PASS persisted account, personal and shared spending after reload");
    await require("./import-browser.cjs")({page,click,expectText});
  } finally {await browser.close();}
};
