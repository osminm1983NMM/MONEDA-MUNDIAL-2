import React, { useState } from 'react';
import { View, Text, TextInput, Button } from 'react-native';
import { buildTransferIntent } from './transferIntent';

export default function PayDraftScreen({ createRequestId, onDraft }) {
  const [kind,setKind] = useState('phone');
  const [recipient,setRecipient] = useState('');
  const [amount,setAmount] = useState('');
  const [notice,setNotice] = useState('');
  function selectKind(next) { setKind(next); setRecipient(''); setNotice(''); }
  function prepare() {
    try {
      const intent = buildTransferIntent({kind,recipient,amount,requestId:createRequestId()});
      if (!intent) { setNotice('Revisa el destinatario y el monto.'); return; }
      if (typeof onDraft !== 'function') { setNotice('Integración DEMO pendiente.'); return; }
      onDraft(intent);
      setNotice('Borrador preparado. No se ha enviado dinero.');
    } catch { setNotice('No se pudo preparar el borrador.'); }
  }
  return <View style={{padding:16,gap:12}}>
    <Text accessibilityRole="header">Moneda Mundial Pay — DEMO</Text>
    <Text>Créditos ficticios MWD. Sin dinero real.</Text>
    <Button title="Teléfono" onPress={()=>selectKind('phone')} disabled={kind==='phone'}/>
    <Button title="Correo" onPress={()=>selectKind('email')} disabled={kind==='email'}/>
    <TextInput accessibilityLabel="Destinatario" value={recipient} onChangeText={setRecipient} autoCapitalize="none" autoCorrect={false} keyboardType={kind==='phone'?'phone-pad':'email-address'} maxLength={254}/>
    <TextInput accessibilityLabel="Monto MWD" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" maxLength={12}/>
    <Button title="Preparar borrador" onPress={prepare}/>
    <Text accessibilityLiveRegion="polite">{notice}</Text>
  </View>;
}
// Parent must treat onDraft as local preparation only, never as transfer confirmation.
