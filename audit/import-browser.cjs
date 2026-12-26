const assert = require('node:assert/strict');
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
  await click("Home");
  await expectText("₹439.5");
  await page.reload();
  await expectText("₹439.5");
  console.log("PASS saved layout reuse, reordering, account isolation, update, removal, duplicates and balance");
};
