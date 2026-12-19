import { chatGPTSignInPath, chatGPTSignOutPath } from "../chatgpt-auth";
import Desk from "./desk";
import "./pilot.css";
export const metadata = {
  title: "Request inbox · Keoyet",
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Desk
      login={chatGPTSignInPath("/pilot")}
      logout={chatGPTSignOutPath("/pilot")}
    />
  );
}
