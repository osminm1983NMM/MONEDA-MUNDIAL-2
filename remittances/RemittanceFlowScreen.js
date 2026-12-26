import React,{useEffect,useState} from 'react';
import {View,Text,TextInput,Button} from 'react-native';
import RemittanceEntryScreen from './RemittanceEntryScreen';
import TransferReviewScreen from './TransferReviewScreen';
import {buildRemittanceDraft} from './transferDraft';
export default function RemittanceFlowScreen({illustrativeRate,createRequestId}){
 const [recipientCode,setCode]=useState(''),[deliveryMethod,setMethod]=useState('CASH_PICKUP'),[input,setInput]=useState(null),[error,setError]=useState('');
 const [formVersion,setFormVersion]=useState(0);
 const rateMatches=!!input && input.quoteInput.rateNumerator===illustrativeRate?.numerator && input.quoteInput.rateDenominator===illustrativeRate?.denominator;
 useEffect(()=>{if(input&&!rateMatches){setInput(null);setError('La tasa cambió. Calcule una nueva simulación.');}},[input,rateMatches]);
 function review(result){try{const q=result.quote;if(q.rateNumerator!==illustrativeRate?.numerator||q.rateDenominator!==illustrativeRate?.denominator)throw new Error('Stale rate');const candidate={requestId:createRequestId(),recipient:{recipientCode:recipientCode.trim(),country:'HN',deliveryMethod},quoteInput:{principalCents:q.principalCents,feeCents:q.feeCents,rateNumerator:q.rateNumerator,rateDenominator:q.rateDenominator}};buildRemittanceDraft(candidate);setInput(candidate);setError('');}catch{setError('Revise el código de beneficiario y la solicitud DEMO.');}}
 return <View><View style={{display:rateMatches?'none':'flex'}}><Text>Beneficiario DEMO</Text><TextInput accessibilityLabel="Código de beneficiario" value={recipientCode} onChangeText={v=>{setCode(v);setError('');}} autoCapitalize="none"/><Button title="Retiro en efectivo" onPress={()=>setMethod('CASH_PICKUP')}/><Button title="Depósito bancario" onPress={()=>setMethod('BANK_DEPOSIT')}/><Text>Método seleccionado: {deliveryMethod}</Text><RemittanceEntryScreen key={formVersion} illustrativeRate={illustrativeRate} onReview={review}/>{error?<Text accessibilityRole="alert">{error}</Text>:null}</View>{rateMatches?<View><TransferReviewScreen input={input}/><Button title="Editar solicitud" onPress={()=>setInput(null)}/><Button title="Descartar solicitud" onPress={()=>{setInput(null);setCode('');setMethod('CASH_PICKUP');setError('');setFormVersion(v=>v+1);}}/></View>:null}</View>;
}
