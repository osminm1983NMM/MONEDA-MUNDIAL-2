import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';

const statusLabel={held:'Reservada',cancelled:'Cancelada',expired:'Vencida'};
const format=cents=>(cents/100).toFixed(2)+' MWD';

export default function ReservationReadScreen({reader,actorId,isCurrentUser}){
 const [data,setData]=useState(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState(false);
 const request=useRef(null);
 useEffect(()=>{
  setData(null);setBusy(false);setError(false);
  return ()=>{const old=request.current;request.current=null;old?.abort();};
 },[actorId,reader]);
 async function refresh(){
  if(request.current||!isCurrentUser(actorId))return;
  const controller=new AbortController();request.current=controller;
  const active=()=>request.current===controller&&!controller.signal.aborted&&isCurrentUser(actorId);
  setBusy(true);setError(false);setData(null);
  try{
   const [wallet,items]=await Promise.all([
    reader.wallet(actorId,controller.signal),
    reader.list(actorId,{limit:50},controller.signal)
   ]);
   if(active())setData({actorId,wallet,items});
  }catch{
   if(active()){setError(true);setData(null);}
   controller.abort();
  }finally{
   if(request.current===controller){request.current=null;if(isCurrentUser(actorId))setBusy(false);}
  }
 }
 const visible=data?.actorId===actorId&&isCurrentUser(actorId)?data:null;
 return <View style={styles.card}>
  <Text style={styles.heading}>Reservas MWD de prueba</Text>
  <Text style={styles.text}>Solo consulta. No es dinero real, no permite desembolsos ni retiros.</Text>
  <TouchableOpacity accessibilityRole="button" accessibilityState={{disabled:busy}} disabled={busy}
   onPress={refresh} style={[styles.button,busy&&styles.disabled]}>
   <Text style={styles.buttonText}>{busy?'Consultando...':'Actualizar reservas'}</Text>
  </TouchableOpacity>
  {error&&<Text accessibilityRole="alert" style={styles.warning}>No se pudieron verificar los datos. Vuelve a consultar.</Text>}
  {visible&&<>
   <Text style={styles.text}>Saldo total: {format(visible.wallet.total)}</Text>
   <Text style={styles.text}>Disponible: {format(visible.wallet.available)}</Text>
   <Text style={styles.text}>Reservado: {format(visible.wallet.reserved)}</Text>
   <Text style={styles.warning}>Última consulta; el saldo puede cambiar. No autoriza operaciones.</Text>
   <Text style={styles.heading}>Reservas recientes (máximo 50)</Text>
   {visible.items.length===0&&<Text style={styles.text}>Sin reservas en esta consulta.</Text>}
   {visible.items.map(item=><View key={item.id} style={styles.entry}>
    <Text style={styles.text}>{format(item.amount)} — {statusLabel[item.status]}</Text>
    <Text style={styles.text}>Vence: {new Date(item.expiresAt).toLocaleString()}</Text>
    <Text selectable style={styles.text}>Referencia: {item.id}</Text>
   </View>)}
  </>}
 </View>;
}
const styles=StyleSheet.create({
 card:{backgroundColor:'#13253e',borderRadius:17,padding:20,marginBottom:17},
 heading:{color:'#fff',fontSize:20,fontWeight:'700',marginBottom:12},
 text:{color:'#d4e0f1',lineHeight:22,marginBottom:8},
 warning:{color:'#f4cc81',marginVertical:10},
 button:{backgroundColor:'#334b68',padding:16,borderRadius:11,marginBottom:12},
 buttonText:{color:'#fff',fontWeight:'700',textAlign:'center'},
 disabled:{opacity:0.5},entry:{backgroundColor:'#14263e',padding:12,marginBottom:10,borderRadius:10}
});
