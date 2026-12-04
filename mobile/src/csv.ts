type TransactionExport = {transactionDate:string;description:string;categoryName:string;type:string;amount:string};
const cell=(value:string,untrusted=true)=>{
  // Neutralize spreadsheet formulas in user-entered text without changing typed amounts.
  const content=untrusted&&/^\s*[=+\-@\t\r\n]/.test(value)?"'"+value:value;
  return `"${content.replace(/"/g,'""')}"`;
};
export function transactionCsv(rows:readonly TransactionExport[]) {
  const header=["Date","Description","Category","Type","Amount (MMK)"].map(x=>cell(x,false)).join(",");
  const data=rows.map(x=>[cell(x.transactionDate.slice(0,10)),cell(x.description),cell(x.categoryName),cell(x.type),cell(x.amount,!/^-?\d+(\.\d+)?$/.test(x.amount))].join(","));
  // UTF-8 BOM helps spreadsheet apps preserve Burmese names and notes.
  return "\ufeff"+[header,...data].join("\r\n")+"\r\n";
}
