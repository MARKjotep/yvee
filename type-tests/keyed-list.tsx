import { State, keyed as rootKeyed } from "yvee";
import { keyed as browserKeyed } from "yvee/browser";
import { keyed as serverKeyed } from "yvee/server";
import type { KeyedList, KeyedRow } from "yvee";
import type { KeyedList as BrowserKeyedList } from "yvee/browser";
import type { KeyedList as ServerKeyedList } from "yvee/server";

const rootIdentity: typeof rootKeyed = browserKeyed;
const serverIdentity: typeof rootKeyed = serverKeyed;
const source = State<readonly string[]>(["a"]);
const render = ({ item, index }: KeyedRow<string>) => <li>{item.value}:{index.value}</li>;
const rootList: KeyedList = rootKeyed(source, { key: item => item, render });
const browserList: BrowserKeyedList = browserKeyed(source, { key: item => item, render });
const serverList: ServerKeyedList = serverKeyed(source, { key: item => item, render });

void [rootIdentity, serverIdentity, rootList, browserList, serverList];
