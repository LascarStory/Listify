import { getRequestConfig } from "next-intl/server";

import messages from "../../messages/ko.json";

/** Korean only for now. English joins in M4; every string already lives in messages/. */
export default getRequestConfig(() => ({
  locale: "ko",
  timeZone: "Asia/Seoul",
  messages,
}));
