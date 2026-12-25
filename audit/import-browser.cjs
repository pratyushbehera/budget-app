const assert = require('node:assert/strict');
module.exports = async ({page,click,expectText}) => {
  await click("Activity");
  const preview = async () => {
    await click("Import");
    await page.getByLabel("Statement file").setInputFiles({
      name:"demo.csv", mimeType:"text/csv",
      buffer:Buffer.from("Date,Narration,Debit,Credit\n2024-04-01,Food market,40.25,\n2024-04-01,Food market,40.25,"),
    });
    const sheet = page.locator('dialog[open]');
    await sheet.locator("select, [role=alert]").first().waitFor();
    assert.equal(await sheet.getByRole("alert").count(),0,await sheet.innerText());
    await sheet.getByRole("combobox",{name:"Account",exact:true}).selectOption({label:"Daily cash"});
    await click("Preview entries");
    await expectText("Duplicate · skipped");
    assert.equal(await sheet.evaluate(el=>el.scrollWidth<=el.clientWidth),true);
  };
  await preview();
  if(process.env.CAPTURE) await page.screenshot({path:process.env.CAPTURE+"/ImportReview.png"});
  await click("Import 1 selected");
  await expectText("1 added to Daily cash");
  await click("Done");
  await preview();
  assert.equal(await page.getByLabel("Include entry 1").isDisabled(),true);
  await click("Close");
  await click("Home");
  await expectText("₹439.5");
  await page.reload();
  await expectText("₹439.5");
  console.log("PASS browser CSV preview, import, duplicate check and persisted balance");
};
