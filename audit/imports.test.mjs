import test from "node:test";
import assert from "node:assert/strict";
import { parseStatement, mapRows } from "../frontend/src/features/imports/statement.js";

const read = (text, order="DMY") => {
  const file=parseStatement(text);
  return mapRows(file,file.mapping,order,[{_id:"1",type:"Expense",name:"Food"},{_id:"2",type:"Expense",name:"Rent"}]);
};
test("quoted Indian amounts, categories, dates and invalid lines",()=>{
  const rows=read('Date,Narration,Debit,Credit\r\n29/02/2024,"Food, cafe","1,20,010.03",\r\n31/02/2024,x,3,\r\n01/03/2024,x,1,2\r\n02/03/2024,x,,20.25');
  assert.equal(rows[0].date,"2024-02-29");
  assert.equal(rows[0].units,-12001003);
  assert.equal(rows[0].categoryId,"1");
  assert.ok(rows[1].error && rows[2].error);
  assert.equal(rows[3].units,2025);
});
test("OFX and QFX signed amounts with account currency",()=>{
  const file='<OFX><CURDEF>INR<STMTTRN><DTPOSTED>20240523120000<TRNAMT>-10.50<FITID>abc<NAME>Food</STMTTRN></OFX>';
  assert.equal(read(file)[0].reference,"abc");
  assert.equal(read(file)[0].units,-1050);
  assert.throws(()=>read(file.replace("INR","USD")));
});
test("month-first, precision, ambiguous mappings and size limits",()=>{
  assert.equal(read("Date;Amount\n12/14/2024;1.10","MDY")[0].date,"2024-12-14");
  assert.ok(read("Date,Amount\n2024-01-01,1.234")[0].error);
  assert.throws(()=>read("Date,Balance\n2024-01-01,5"));
  assert.throws(()=>read("Date,Amount\n"+"2024-01-01,5\n".repeat(101)));
});
