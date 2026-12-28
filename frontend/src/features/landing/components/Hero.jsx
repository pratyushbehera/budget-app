import { ArrowLeftRight, Users, Target } from "lucide-react";
import { Landscape } from "../../../shared/components/Landscape";

export function Hero() {
  return <div className="fp-intro">
    <div className="hero">
      <Landscape />
      <h1>Know where<br />your money goes.</h1>
    </div>
    <div className="fp-benefits">
      <div><ArrowLeftRight />Track spending across accounts</div>
      <div><Users />Split expenses with friends</div>
      <div><Target />Plan your month and save for goals</div>
    </div>
  </div>;
}
