import {useEffect,useState} from 'react';
import Pagination from './Pagination.jsx';
import ScrollList from './ScrollList.jsx';
import EmptyState from './EmptyState.jsx';

export default function PaginatedScrollList({items,renderItem,label,empty='Nenhum registro encontrado.'}){
  const [page,setPage]=useState(1),[size,setSize]=useState(10);
  const pages=Math.max(1,Math.ceil(items.length/size));
  const current=Math.min(page,pages);
  useEffect(()=>{setPage(previous=>Math.min(previous,pages));},[pages]);
  return <>
    <ScrollList label={label} className="rows" resetKey={current+'-'+size}>
      {items.length?items.slice((current-1)*size,current*size).map(renderItem):<EmptyState>{empty}</EmptyState>}
    </ScrollList>
    {items.length>0&&<Pagination page={current} pageSize={size} total={items.length} onPageChange={setPage} onPageSizeChange={value=>{setSize(value);setPage(1);}}/>}
  </>;
}
