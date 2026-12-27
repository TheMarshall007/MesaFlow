import FormField from '../ui/FormField.jsx';
export default function TableSelect({label='Mesa',tables,value,onChange,placeholder,required=true}){
  return <FormField>{label}<select required={required} value={value} onChange={onChange}>
    {placeholder&&<option value="">{placeholder}</option>}
    {tables.map(table=><option key={table.id} value={table.id}>Mesa {table.number} · {table.area}</option>)}
  </select></FormField>;
}
