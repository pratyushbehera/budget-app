const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const html=require("node:fs").readFileSync("design/preview.html","utf8");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||"/usr/bin/chromium"});
 try{
 for(const width of [390,1280,320,360,430,768,900]){
 const page=await browser.newPage({viewport:{width,height:width===390?844:width>=900?800:680},isMobile:width<900,hasTouch:width<900,reducedMotion:"reduce"});
 page.setDefaultTimeout(7000);
 const errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 await page.setContent(html);
 const click=name=>page.getByRole("button",{name,exact:true}).click();
 const shot=async name=>{
 if([390,1280].includes(width) && process.env.CAPTURE) await page.screenshot({path:process.env.CAPTURE+"/"+(width===1280?"Desktop":"Mobile")+name+".png"});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && [...document.querySelectorAll("dialog")].every(el=>el.scrollWidth<=el.clientWidth)));
 };
 await shot("Home");
 const dock=await page.locator("nav").boundingBox();
 assert.ok(dock.x>0 && dock.y>0 && dock.x+dock.width<width);
 assert.equal(dock.y<100,width>=900);
 assert.ok(await page.locator("nav button").evaluateAll(nodes=>nodes.every(n=>n.offsetWidth>=44&&n.offsetHeight>=44)));
 await click("Switch theme");
 await shot("Light");
 await click("Switch theme");
 await click("Add");
 await page.getByLabel("Amount",{exact:true}).fill("450");
 await shot("Quick");
 await click("Save expense");
 await page.getByText("₹16,350",{exact:true}).waitFor();
 await click("Groups");
 await click("Add group expense");
 await page.getByLabel("Amount",{exact:true}).fill("100");
 await page.getByLabel("Paid by").selectOption("1");
 await page.getByText("₹33.34",{exact:true}).waitFor();
 await shot("Group");
 await click("Save expense");
 await page.getByText("You owe ₹33.34").waitFor();
 await click("Activity");
 await page.getByLabel("Search activity").fill("Goa");
 await page.getByRole("button",{name:/Goa trip/}).waitFor();
 await click("Home");
 await page.getByText("₹46,595",{exact:true}).waitFor();
 await page.getByText("₹2,255",{exact:true}).waitFor();
 await click("Plan");
 await page.getByText("₹16,316.66",{exact:true}).waitFor();
 assert.deepEqual(errors,[]);
 await page.close();
 console.log("PASS",width);
 }
 }finally{await browser.close();}
})();
