import React,{useState} from 'react';
import {View,Text,TextInput,Button} from 'react-native';
import RemittanceEntryScreen from './RemittanceEntryScreen';
import TransferReviewScreen from './TransferReviewScreen';
export default function RemittanceFlowScreen({illustrativeRate,createRequestId}){
 const [recipientCode,setCode]=useState(''),[deliveryMethod,setMethod]=useState('CASH_PICKUP'),[input,setInput]=useState(null),[error,setError]=useState('');
 if(input)return <View><TransferReviewScreen input={input}/><Button title="Editar solicitud" onPress={()=>setInput(null)}/></View>;
 function review(result){try{const q=result.quote;const requestId=createRequestId();setInput({requestId,recipient:{recipientCode:recipientCode.trim(),country:'HN',deliveryMethod},quoteInput:{principalCents:q.principalCents,feeCents:q.feeCents,rateNumerator:q.rateNumerator,rateDenominator:q.rateDenominator}});setError('');}catch{setError('No se pudo preparar la solicitud DEMO.');}}
 return <View><Text>Beneficiario DEMO</Text><TextInput accessibilityLabel="Código de beneficiario" value={recipientCode} onChangeText={setCode} autoCapitalize="none"/><Button title="Retiro en efectivo" onPress={()=>setMethod('CASH_PICKUP')}/><Button title="Depósito bancario" onPress={()=>setMethod('BANK_DEPOSIT')}/><Text>Método seleccionado: {deliveryMethod}</Text><RemittanceEntryScreen illustrativeRate={illustrativeRate} onReview={review}/>{error?<Text accessibilityRole="alert">{error}</Text>:null}</View>;
}
