import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import type { TransactionListResponse } from "../../src/types/api";
import type { RecentTransaction } from "../../src/types/dashboard";
import { query, request } from "./api";
import { transactionCsv } from "./csv";

export async function shareTransactions(filters:Record<string,string|number|undefined>) {
  if(!(await Sharing.isAvailableAsync()))throw new Error("File sharing is unavailable on this device.");
  const pageData=(page:number)=>request<TransactionListResponse>("/transactions"+query({...filters,page,limit:100}));
  const first=await pageData(1);
  if(!first.data.length)throw new Error("No matching transactions to export.");
  if(first.pagination.totalPages>100)throw new Error("More than 10,000 rows match. Narrow your filters before exporting.");
  const rows:RecentTransaction[]=[...first.data];
  for(let page=2;page<=first.pagination.totalPages;page++)rows.push(...(await pageData(page)).data);
  const directory=new Directory(Paths.cache,"myfinance-exports");
  directory.create({idempotent:true,intermediates:true});
  const now=Date.now();
  for(const old of directory.list())if(old instanceof File&&/^transactions-\d+\.csv$/.test(old.name)&&Number(old.name.match(/\d+/)?.[0])<now-86400000)old.delete();
  const file=new File(directory,`transactions-${now}.csv`);
  file.write(transactionCsv(rows));
  await Sharing.shareAsync(file.uri,{mimeType:"text/csv",UTI:"public.comma-separated-values-text",dialogTitle:"Export transactions"});
}
