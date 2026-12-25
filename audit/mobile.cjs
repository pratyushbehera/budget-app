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
  ["/api/groups/"+group._id+"/summary"]:{rawBalances:{},settlements:[],totalPaid:[]}
};
(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || "/usr/bin/chromium"});
  try {
    const page = await browser.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true,serviceWorkers:"block"});
    page.setDefaultTimeout(5000);
    await page.addInitScript(() => localStorage.setItem("auth-token","fixture"));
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
    const warning = page.getByText(/Split total .*must equal/);
    await warning.waitFor();
    console.log(await warning.textContent());
    const equal = page.getByRole("button",{name:/^equal$/i});
    await page.waitForTimeout(500); // let the drawer finish opening before measuring
    console.log("Equal",await equal.boundingBox(),"Save",await page.getByRole("button",{name:"Save",exact:true}).boundingBox());
    if (process.env.CAPTURE) await page.screenshot({path:"entry.png"});
    await equal.scrollIntoViewIfNeeded();
    if (process.env.CAPTURE) await page.screenshot({path:"split.png"});
    await amount.fill("1500");
    await warning.waitFor({state:"hidden"});
    console.log("No split warning for 1500");
  } finally { await browser.close(); }
})();
