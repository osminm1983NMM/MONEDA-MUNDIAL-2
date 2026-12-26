import React,{useEffect,useState} from 'react';
import {View,Text,TextInput,Button} from 'react-native';
import RemittanceDraftScreen from './RemittanceDraftScreen';
import {reviewRemittance} from './quoteReview';
function cents(raw){if(!/^\d{1,6}(\.\d{1,2})?$/.test(raw))throw new Error('Invalid amount');const [a,b='']=raw.split('.');return Number(a)*100+Number(b.padEnd(2,'0'));}
export default function RemittanceEntryScreen({illustrativeRate,onReview}){
 const [amount,setAmount]=useState(''),[fee,setFee]=useState(''),[draft,setDraft]=useState(null),[error,setError]=useState('');
 // A rate mismatch must discard the old draft, not merely hide it. If a
 // previous rate later reappears, the user still has to recalculate.
 useEffect(()=>{
  if(draft&&(draft.rateNumerator!==illustrativeRate?.numerator||draft.rateDenominator!==illustrativeRate?.denominator)){
   setDraft(null);setError('La tasa cambió. Calcule una nueva simulación.');
  }
 },[draft,illustrativeRate?.numerator,illustrativeRate?.denominator]);
 function change(setter,value){setter(value);setDraft(null);setError('');}
 function preview(){try{const principalCents=cents(amount),feeCents=cents(fee);if(principalCents<=0)throw new Error();const candidate={principalCents,feeCents,rateNumerator:illustrativeRate.numerator,rateDenominator:illustrativeRate.denominator};reviewRemittance(candidate);setDraft(candidate);setError('');}catch{setDraft(null);setError('Revise los importes y la tasa DEMO.');}}
 return <View><Text>Remesas DEMO USD–HNL</Text><Text>Importe USD</Text><TextInput accessibilityLabel="Importe USD" keyboardType="decimal-pad" value={amount} onChangeText={v=>change(setAmount,v)}/><Text>Comisión ilustrativa USD</Text><TextInput accessibilityLabel="Comisión USD" keyboardType="decimal-pad" value={fee} onChangeText={v=>change(setFee,v)}/><Button title="Calcular simulación" onPress={preview}/>{error?<Text accessibilityRole="alert">{error}</Text>:null}{draft && draft.rateNumerator===illustrativeRate?.numerator && draft.rateDenominator===illustrativeRate?.denominator?<RemittanceDraftScreen input={draft} onReview={onReview}/>:null}</View>;
}
