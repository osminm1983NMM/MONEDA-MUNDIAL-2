import React,{useState} from 'react';
import {View,Text,TextInput,Button} from 'react-native';
import {previewSupportRequest} from './requestPreview';
export default function NexusPreviewScreen({createRequestId}){
 const [amount,setAmount]=useState(''),[result,setResult]=useState(null),[error,setError]=useState('');
 function preview(){try{if(!/^\d{1,6}(\.\d{1,2})?$/.test(amount))throw Error();const [a,b='']=amount.split('.');const nowMs=Date.now();setResult(previewSupportRequest({request:{requestId:createRequestId(),amountCents:Number(a)*100+Number(b.padEnd(2,'0')),currency:'USD',nowMs,expiresAtMs:nowMs+86400000},commitments:[]}));setError('');}catch{setResult(null);setError('Revise el importe.');}}
 return <View><Text>Nexus — apoyo familiar DEMO</Text><TextInput accessibilityLabel="Importe USD" keyboardType="decimal-pad" value={amount} onChangeText={v=>{setAmount(v);setResult(null);setError('');}}/><Button title="Simular solicitud familiar" onPress={preview}/>{result?<Text>Solicitud local: USD {(result.draft.amountCents/100).toFixed(2)}. Sin aportantes vinculados. No enviada. Vigencia ilustrativa hasta {new Date(result.draft.expiresAtMs).toLocaleString()}.</Text>:null}{result?<Button title="Descartar borrador" onPress={()=>{setResult(null);setAmount('');setError('');}}/>:null}{error?<Text accessibilityRole="alert">{error}</Text>:null}</View>;
}
