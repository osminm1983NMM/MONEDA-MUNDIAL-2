import React, { useState } from 'react';
import { View, Text, TextInput, Button } from 'react-native';
import { buildTransferIntent } from './transferIntent';

export default function PayDraftScreen({ createRequestId, onDraft }) {
  const [kind,setKind] = useState('phone');
  const [recipient,setRecipient] = useState('');
  const [amount,setAmount] = useState('');
  const [notice,setNotice] = useState('');
  const [draft,setDraft] = useState(null);
  function invalidate(){setDraft(null);setNotice('');}
  function selectKind(next) { setKind(next); setRecipient(''); invalidate(); }
  function prepare() {
    try {
      const intent = buildTransferIntent({kind,recipient,amount,requestId:createRequestId()});
      if (!intent) { setNotice('Revisa el destinatario y el monto.'); return; }
      if (typeof onDraft !== 'function') { setNotice('Integración DEMO pendiente.'); return; }
      onDraft(intent);
      setDraft(intent);
      setNotice('Borrador preparado. No se ha enviado dinero.');
    } catch { setNotice('No se pudo preparar el borrador.'); }
  }
  return <View style={{padding:16,gap:12}}>
    <Text accessibilityRole="header">Moneda Mundial Pay — DEMO</Text>
    <Text>Créditos ficticios MWD. Sin dinero real.</Text>
    <Button title="Teléfono" onPress={()=>selectKind('phone')} disabled={kind==='phone'}/>
    <Button title="Correo" onPress={()=>selectKind('email')} disabled={kind==='email'}/>
    <TextInput accessibilityLabel="Destinatario" value={recipient} onChangeText={v=>{setRecipient(v);invalidate();}} autoCapitalize="none" autoCorrect={false} keyboardType={kind==='phone'?'phone-pad':'email-address'} maxLength={254}/>
    <TextInput accessibilityLabel="Monto MWD" value={amount} onChangeText={v=>{setAmount(v);invalidate();}} keyboardType="decimal-pad" maxLength={12}/>
    <Button title="Preparar borrador" onPress={prepare}/>
    {draft && <View><Text>Resumen DEMO</Text><Text>Destinatario: {draft.alias}</Text><Text>Monto: {(draft.amountCents/100).toFixed(2)} MWD</Text><Text>Referencia DEMO: {draft.requestId}</Text><Text>Identidad sin verificar. Envío deshabilitado.</Text><Button title="Descartar borrador" onPress={()=>{setRecipient('');setAmount('');invalidate();}}/></View>}
    <Text accessibilityLiveRegion="polite">{notice}</Text>
  </View>;
}
// Parent must treat onDraft as local preparation only, never as transfer confirmation.
