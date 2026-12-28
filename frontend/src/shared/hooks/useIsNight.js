import { useEffect, useState } from "react";

// Evening runs from 6 pm to 6 am on the device's clock.
const night = () => {
  const hour = new Date().getHours();
  return hour >= 18 || hour < 6;
};

export function useIsNight() {
  const [value, setValue] = useState(night);
  useEffect(() => {
    const timer = setInterval(() => setValue(night()), 60000);
    return () => clearInterval(timer);
  }, []);
  return value;
}
