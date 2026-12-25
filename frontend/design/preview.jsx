import { useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Home, ArrowLeftRight, Plus, Users, PieChart, Sun, Moon, Landmark, Wallet,
  Car, Utensils, ShoppingBag, ChevronRight, ArrowDownLeft, X, Check, Waves,
  Eye, EyeOff, HelpCircle } from "lucide-react";
import { calculateSplit } from "../src/features/transactions/hooks/splitMath.mjs";

const tabs = [["Home", Home],["Activity", ArrowLeftRight],["Add", Plus],["Groups", Users],["Plan", PieChart]];
const people = ["You","Rahul","Priya"];
const accounts = ["HDFC Bank","Cash"];
const categories = { Food:Utensils, Travel:Car, Shopping:ShoppingBag, Other:Wallet };
const initial = [
  { name:"Dinner at Olive",tag:"Food",account:0,amount:85000 },
  { name:"Uber",tag:"Travel",account:1,amount:24500 },
  { name:"Salary",tag:"Income",account:0,amount:-6500000 },
  { name:"Groceries",tag:"Shopping",account:0,amount:210500 },
  { name:"Rent",tag:"Other",account:0,amount:2000000 },
];
const budget = 4000000;
const money = n => `₹${(n/100).toLocaleString("en-IN",{ minimumFractionDigits:n%100?2:0,maximumFractionDigits:2 })}`;
const total = rows => rows.reduce((sum,r)=>sum+r.amount,0);

export function Landscape(){
  return <svg className="art" viewBox="0 0 340 166" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="disc" x2="0" y2="1"><stop stopColor="#ffedbb"/><stop offset="1" stopColor="#d99c5c"/></linearGradient></defs>
    <circle cx="270" cy="50" r="21" fill="url(#disc)"/>
    {[0,1,2].map((k)=><g key={k}>
      {Array.from({ length:25 },(_,i)=><path key={i} d={`M-5 ${98+i*1.7} Q80 ${125+i*2} 155 ${91+i*2} T250 ${[71,95,84][k]+i*1.7} Q300 ${[35,100,73][k]+i*2} 350 ${[61,28,91][k]+i*2} V170 H-5Z`}
        stroke={["#88ccac","#83d7b7","#47ae90"][k]} strokeWidth=".65" strokeOpacity=".5" fill={["#205448","#143e36","#10312e"][k]}/>)}
    </g>)}
  </svg>;
}

export function Sheet({ title,close,children }){
  const ref=useRef();
  useEffect(()=>{
    const el=ref.current;
    el.showModal();
    el.querySelector("input")?.focus();
    return ()=>el.close();
  },[]);
  return <dialog ref={ref} aria-label={title} onCancel={close} onClick={e=>{if(e.target===ref.current)close();}}>
    <section><header><h2>{title}</h2><button aria-label="Close" onClick={close}><X/></button></header>{children}</section>
  </dialog>;
}

export function Entry({ group,close,save }){
  const [value,setValue]=useState("");
  const [tag,setTag]=useState("Food");
  const [payer,setPayer]=useState(0);
  const [account,setAccount]=useState(0);
  const [note,setNote]=useState("");
  const split=calculateSplit(value,"equal",people.map(()=>({})));
  const amount=Math.round(Number(value)*100);
  const valid=split.isSplitValid && amount<=999999999;
  function submit(e){
    e.preventDefault();
    if(!valid)return;
    const shares=split.splitDetails.map(s=>Math.round(s.amount*100));
    save({ name:note.trim()||(group?"Goa trip":tag),tag:group?"Group":tag,
      amount:group?shares[0]:amount,account:group&&payer?null:account,
      ...(group?{ payer,shares,bill:amount }:{}) });
  }
  return <Sheet title={group?"Goa trip · Add expense":"Add expense"} close={close}>
    <form onSubmit={submit}>
      <label className="amount">₹<input aria-label="Amount" inputMode="decimal" placeholder="0" value={value}
        onChange={e=>setValue(e.target.value)} /></label>
      {value&&!valid&&<p role="alert">Enter ₹0.01 to ₹99,99,999.99 with up to two decimals.</p>}
      {group?<>
        <label>Paid by<select value={payer} onChange={e=>setPayer(+e.target.value)}>
          {people.map((p,i)=><option key={p} value={i}>{p}</option>)}</select></label>
        <div className="split"><small>Equal split · 3 people</small>
          {people.map((p,i)=><div key={p}>{p}<b>{valid?money(Math.round(split.splitDetails[i].amount*100)):"—"}</b></div>)}
        </div>
      </>:<div className="categories">{Object.entries(categories).map(([c,Icon])=>
        <button key={c} type="button" aria-pressed={tag===c} onClick={()=>setTag(c)}><Icon/>{c}</button>)}</div>}
      {payer===0?<label>Pay from<select value={account} onChange={e=>setAccount(+e.target.value)}>
        {accounts.map((a,i)=><option value={i} key={a}>{a}</option>)}</select></label>:<p>Only {people[payer]} can select their account.</p>}
      <input className="note" aria-label="Note" placeholder="Add a note (optional)" value={note} maxLength={50} onChange={e=>setNote(e.target.value)}/>
      <button className="primary" disabled={!valid}>Save expense</button>
    </form>
  </Sheet>;
}

export function App(){
  const [tab,setTab]=useState("Home");
  const [light,setLight]=useState(false);
  const [hidden,setHidden]=useState(false);
  const [sheet,setSheet]=useState(null);
  const [rows,setRows]=useState(() => initial.map(r => ({ ...r, id:crypto.randomUUID() })));
  const [toast,setToast]=useState(false);
  const [search,setSearch]=useState("");
  const expenses=rows.filter(r=>r.amount>0);
  const spent=total(expenses);
  const groupRows=rows.filter(r=>r.shares);
  const balance=i=>[500000,250000][i]-rows.reduce((n,r)=>n+(r.account===i?(r.bill??r.amount):0),0);
  const fmt=n=>hidden?"••••":money(Math.abs(n));
  const net=groupRows.reduce((n,r)=>n+(r.payer===0?r.bill:0)-r.amount,0);
  function navigate(t){setTab(t);setSearch("");window.scrollTo(0,0);}
  useEffect(()=>{if(toast){const id=setTimeout(()=>setToast(false),2000);return ()=>clearTimeout(id);}},[toast]);
  function list(items){
    return items.length?items.map(r=>{
      const Icon=categories[r.tag]||(r.shares?Users:ArrowDownLeft);
      return <button className="row" key={r.id} onClick={()=>setSheet(r)}>
        <span className={`icon ${r.tag}`}><Icon/></span><span className="description">{r.name}<small>{r.shares?"Your share":`${r.tag} · ${accounts[r.account]}`}</small></span>
        <strong className={r.amount<0?"positive":""}>{r.amount<0?"+":"−"}{fmt(r.amount)}</strong>
      </button>;
    }):<p>{search?"No matches. Try a different name.":"No expenses yet."}</p>;
  }
  const hero=<button className="hero" onClick={()=>navigate("Plan")}>
    <Landscape/><span>{spent>budget?"Over budget":"Left to spend"}</span>
    <strong>{fmt(budget-spent)}</strong>
    <div className="meter"><progress max={budget} value={spent}/><div>{Math.round(spent/budget*100)}% used <span>{fmt(budget)} budget</span></div></div>
  </button>;
  return <div className={light?"app light":"app"}>
    <main>
      <div className="brand"><Waves/>FinPal</div>
      <header><div><small>SEPTEMBER 2026</small><h1>{tab==="Home"?"Hi, Pratyush":tab}</h1></div>
        <button aria-label="About preview" onClick={()=>setSheet("about")}><HelpCircle/></button>
        <button aria-label="Hide amounts" aria-pressed={hidden} onClick={()=>setHidden(!hidden)}>{hidden?<EyeOff/>:<Eye/>}</button>
        <button aria-label="Switch theme" onClick={()=>setLight(!light)}>{light?<Moon/>:<Sun/>}</button>
      </header>
      <article key={tab} className={tab.toLowerCase()}>
        {tab==="Home"&&<><div className="overview">{hero}
          <h2>Accounts</h2><div className="accounts">{accounts.map((name,i)=><button key={name} onClick={()=>setSheet(name)}>
            <span>{i?<Wallet/>:<Landmark/>}{name}</span><strong>{balance(i)<0?"−":""}{fmt(balance(i))}</strong>
          </button>)}</div>
        </div><div className="recent"><div className="heading"><h2>Recent activity</h2><button onClick={()=>navigate("Activity")}>View all <ChevronRight size={16}/></button></div>
          {list(rows.slice(0,5))}</div></>}
        {tab==="Activity"&&<><input className="note" type="search" aria-label="Search activity" placeholder="Search activity" value={search} onChange={e=>setSearch(e.target.value)}/>
          {list(rows.filter(r=>(`${r.name} ${r.tag}`).toLowerCase().includes(search.toLowerCase())))}</>}
        {tab==="Groups"&&<><div className="panel"><Waves/><h2>Goa trip</h2><p>You, Rahul and Priya</p>
          <strong>{net===0?"You're settled":(net>0?"You get ":"You owe ")+fmt(net)}</strong>
          <button className="primary" onClick={()=>setSheet("group")}><Plus/>Add group expense</button></div>
        <h2>Shared expenses</h2>{list(groupRows)}</>}
        {tab==="Plan"&&<>{hero}<h2>Spending by category</h2>{[...Object.keys(categories),"Group"].map(tag=>
          <div className="row" key={tag}>{tag}<strong>{fmt(total(expenses.filter(r=>r.tag===tag)))}</strong></div>)}</>}
      </article>
    </main>
    <nav aria-label="Main">{tabs.map(([name,Icon])=><button key={name} aria-label={name} aria-current={tab===name?"page":undefined}
      onClick={()=>name==="Add"?setSheet(tab==="Groups"?"group":"personal"):navigate(name)}>
      <Icon/><span>{name}</span></button>)}</nav>
    {toast&&<aside role="status"><Check/>Saved in preview</aside>}
    {["personal","group"].includes(sheet)?<Entry group={sheet==="group"} close={()=>setSheet(null)} save={r=>{setRows([{ ...r, id:crypto.randomUUID() },...rows]);setSheet(null);setSearch("");setToast(true);}}/>:
      sheet&&<Sheet title={sheet.name|| (sheet==="about"?"FinPal preview":sheet)} close={()=>setSheet(null)}>
        {sheet==="about"?<p>Interactive design preview with sample data. Changes stay here until you reload. No accounts are connected.</p>:
          sheet.name?<><h2>{fmt(sheet.amount)}{sheet.shares?" · Your share":""}</h2><p>{sheet.shares?`${people[sheet.payer]} paid ${fmt(sheet.bill)} · Goa trip`:`${sheet.tag} · ${accounts[sheet.account]}`}</p></>:
            <><p>Current balance</p><h2>{balance(accounts.indexOf(sheet))<0?"−":""}{fmt(balance(accounts.indexOf(sheet)))}</h2>
              {list(rows.filter(r=>r.account===accounts.indexOf(sheet)).map(r=>r.bill?{ ...r,amount:r.bill,shares:null,tag:"Group payment" }:r))}</>}
      </Sheet>}
  </div>;
}
createRoot(document.getElementById("root")).render(<App/>);
