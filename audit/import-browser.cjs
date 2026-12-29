const assert = require('node:assert/strict');
const { makePdf, savings } = require("./statement-pdf.cjs");

// A locked statement whose first entry was already imported from CSV.
async function pdf({page,click,expectText}) {
  const sheet = page.locator("dialog[open]");
  const capture = async name => {
    if(process.env.CAPTURE) await page.screenshot({path:`${process.env.CAPTURE}/${name}.png`,animations:"disabled"});
  };
  const open = async () => {
    await click("Import");
    await page.getByLabel("Statement file").setInputFiles({name:"demo.pdf",mimeType:"application/pdf",
      buffer:makePdf([savings([["01/04/24",["UPI-FOOD MARKET","REF 1234"],-40.25],["02/04/24","UPI-TEA STALL",-20],
        ["02/04/24","UPI-TEA STALL",-20],["03/04/24","SELF TXN TO SAVINGS",-500]])],{password:"SAM1234"})});
    await page.getByLabel("PDF password").fill("wrong");
    await click("Open statement");
    await expectText("That password did not open this statement. Try again.");
    await page.getByLabel("PDF password").fill("SAM1234");
    await capture("PdfPassword");
    await click("Open statement");
    await expectText("4 entries found");
    await expectText("The amounts match the statement’s running balance.");
    assert.equal(await page.getByLabel("PDF password").count(),0);
    await sheet.getByRole("combobox",{name:"Account",exact:true}).selectOption({label:"Daily cash"});
    assert.equal(await page.getByLabel("Date order").count(),0);
    await capture("PdfFound");
    await click("Preview entries");
  };
  await open();
  await expectText("Possible duplicate · Looks like “Food market” on 1 Apr 2024");
  await expectText("Daily cash · 2 of 4 selected");
  await expectText("This looks like a transfer or a card bill payment. Include it only if it is income or spending.");
  await page.getByLabel("Category for entry 2").selectOption("");
  await page.getByLabel("Category for entry 3").selectOption("");
  await page.getByLabel("Category for all expense entries without one").selectOption({label:"Food"});
  assert.equal(await sheet.evaluate(el=>el.scrollWidth<=el.clientWidth),true);
  await capture("PdfReview");
  await page.getByText("Daily cash stays at ₹439.5",{exact:true}).scrollIntoViewIfNeeded();
  await capture("PdfConfirm");
  await click("Import 2 selected");
  await expectText("2 added to Daily cash");
  await click("Done");
  await open();
  await expectText("Duplicate · skipped");
  assert.equal(await page.getByText("Duplicate · skipped",{exact:true}).count(),2);
  assert.equal(await page.getByRole("button",{name:"Import 0 selected"}).isDisabled(),true);
  await click("Close");
  console.log("PASS locked PDF, running balance, matches, equal purchases, unchanged balance and repeat import");
}
module.exports = async ({page,click,expectText}) => {
  await click("Activity");
  const preview = async (repeat = false) => {
    await click("Import");
    await page.getByLabel("Statement file").setInputFiles({
      name:"demo.csv", mimeType:"text/csv",
      buffer:Buffer.from(repeat
        ? "Credit,Outgoing,Narration,Posted on\n,40.25,Food market,04/01/2024\n,40.25,Food market,04/01/2024"
        : "Posted on,Narration,Outgoing,Credit\n04/01/2024,Food market,40.25,\n04/01/2024,Food market,40.25,"),
    });
    const sheet = page.locator('dialog[open]');
    await sheet.locator("select, [role=alert]").first().waitFor();
    assert.equal(await sheet.getByRole("alert").count(),0,await sheet.innerText());
    await sheet.getByRole("combobox",{name:"Account",exact:true}).selectOption({label:"Daily cash"});
    const field = name=>sheet.getByRole("combobox",{name,exact:true});
    if (!repeat) {
      await field("Date").selectOption("0");
      await field("Debit").selectOption("2");
      await field("Date order").selectOption("MDY");
    } else {
      await expectText("Saved layout");
      assert.equal(await field("Date").inputValue(),"3");
      assert.equal(await field("Debit").inputValue(),"1");
      assert.equal(await field("Date order").inputValue(),"MDY");
      await field("Account").selectOption({label:"Reserve"});
      assert.equal(await field("Debit").inputValue(),"-1");
      assert.equal(await field("Date order").inputValue(),"DMY");
      await field("Account").selectOption({label:"Daily cash"});
      await expectText("Saved layout");
      if(process.env.CAPTURE) await page.screenshot({path:process.env.CAPTURE+"/SavedLayout.png",animations:"disabled"});
    }
    await click("Preview entries");
    await expectText("Duplicate · skipped");
    assert.equal(await sheet.evaluate(el=>el.scrollWidth<=el.clientWidth),true);
  };
  await preview();
  if(process.env.CAPTURE) await page.screenshot({path:process.env.CAPTURE+"/LayoutReview.png",animations:"disabled"});
  await click("Save layout");
  await expectText("Saved layout");
  assert.equal(await page.getByLabel("Keep today’s balance").isChecked(),true);
  await expectText("Daily cash stays at ₹479.75");
  await page.getByLabel("Keep today’s balance").uncheck();
  await expectText("Daily cash goes from ₹479.75 to ₹439.5");
  await click("Import 1 selected");
  await expectText("1 added to Daily cash");
  await click("Done");
  await page.reload();
  await preview(true);
  assert.equal(await page.getByLabel("Include entry 1").isDisabled(),true);
  await click("Edit mapping");
  await page.getByLabel("Date order").selectOption("DMY");
  await expectText("Layout changed");
  await click("Preview entries");
  await click("Update layout");
  await click("Edit mapping");
  const destination = page.getByRole("combobox",{name:"Account",exact:true});
  await destination.selectOption({label:"Reserve"});
  await destination.selectOption({label:"Daily cash"});
  await expectText("Saved layout");
  assert.equal(await page.getByLabel("Date order").inputValue(),"DMY");
  await click("Forget layout");
  assert.equal(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith("finpal.layout.")).length),0);
  await click("Close");
  await pdf({page,click,expectText});
  await click("Home");
  await expectText("₹439.5");
  await page.reload();
  await expectText("₹439.5");
  console.log("PASS saved layout reuse, reordering, account isolation, update, removal, duplicates and balance");
};
