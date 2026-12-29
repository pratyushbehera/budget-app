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
const fixtures = {
  "/api/auth/me":users[0],
  "/api/categories":[{_id:"000000000000000000000005",name:"Dinner",type:"Expense",group:"Wants"}],
  "/api/groups":[group],
  ["/api/groups/"+group._id]:group,
  ["/api/groups/"+group._id+"/summary"]:{rawBalances:{},settlements:[],totalPaid:[]},
  "/api/v1/accounts/repayments":{more:false,repayments:[]}
};
(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || "/usr/bin/chromium"});
  try {
    const page = await browser.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true,serviceWorkers:"block"});
    page.setDefaultTimeout(5000);
    page.setDefaultNavigationTimeout(30000);
    await page.addInitScript(() => localStorage.setItem("auth-token","fixture"));
    const assert = require("node:assert/strict");
    await page.route("**/*",route => {
      const url = new URL(route.request().url());
      if(url.origin !== origin) return route.abort();
      if(url.pathname.startsWith("/api/")) return route.fulfill({json:fixtures[url.pathname] || []});
      return route.continue();
    });
    page.on("pageerror",e => console.error(e.message));
    await page.goto(origin+"/groups/"+group._id);
    await page.getByText("Add Transaction",{exact:true}).first().click();
    const amount = page.locator("#amount");
    await amount.fill("100");
    await page.locator("select[name=paidBy]").selectOption(users[1]._id);
    await page.getByText("₹33.34",{exact:true}).waitFor();
    const posted = page.waitForRequest(r => r.url() === origin+"/api/transactions" && r.method() === "POST");
    await page.getByRole("button",{name:"Save expense",exact:true}).click();
    const body = (await posted).postDataJSON();
    assert.equal(body.paidBy,users[1]._id);
    assert.equal(body.groupId,group._id);
    assert.deepEqual(body.splitDetails.map(s => s.shareAmount),[33.34,33.33,33.33]);
    console.log("PASS mobile group expense, second payer and exact shares");
  } finally { await browser.close(); }
})();
