const Tab = ({ tabs = [], active, onChange, label }) => (
  <div className="fp-ui">
    <div className="fp-switch" role="group" aria-label={label}>
      {tabs.map(tab => <button key={tab.value} aria-pressed={active === tab.value}
        onClick={() => onChange(tab.value)}>{tab.label}</button>)}
    </div>
  </div>
);

export default Tab;
