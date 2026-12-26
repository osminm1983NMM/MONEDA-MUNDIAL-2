import React,{useState} from 'react';
import {View,Text,TextInput,Button} from 'react-native';
import {reviewGoalPlan} from './reviewPlan';
const fields=[['target','Meta USD'],['saved','Ahorro actual USD'],['months','Meses'],['income','Ingreso mensual USD'],['essential','Gastos esenciales USD'],['debt','Deudas mensuales USD'],['reserve','Reserva mensual USD']];
function cents(s){if(!/^\d{1,6}(\.\d{1,2})?$/.test(s))throw Error();const [a,b='']=s.split('.');return Number(a)*100+Number(b.padEnd(2,'0'));}
export default function IntelligencePreviewScreen(){
 const [values,setValues]=useState({}),[result,setResult]=useState(null),[error,setError]=useState('');
 function preview(){try{if(!/^\d{1,3}$/.test(values.months||''))throw Error();setResult(reviewGoalPlan({targetCents:cents(values.target),savedCents:cents(values.saved),months:Number(values.months),budget:{currency:'USD',incomeCents:cents(values.income),essentialCents:cents(values.essential),debtCents:cents(values.debt),reserveCents:cents(values.reserve)}}));setError('');}catch{setResult(null);setError('Revise todos los campos. Use cero cuando corresponda.');}}
 return <View><Text>MW Intelligence — simulación local DEMO</Text>{fields.map(([key,label])=><View key={key}><Text>{label}</Text><TextInput accessibilityLabel={label} keyboardType={key==='months'?'number-pad':'decimal-pad'} value={values[key]||''} onChangeText={v=>{setValues(old=>({...old,[key]:v}));setResult(null);setError('');}}/></View>)}<Button title="Simular meta" onPress={preview}/>{result?<View><Text>Ahorro mensual necesario: USD {(result.plan.savings.monthlyCents/100).toFixed(2)}</Text><Text>Brecha mensual de ahorro: USD {(result.plan.monthlyGapCents/100).toFixed(2)}</Text><Text>{result.plan.feasibleUnderAssumptions?'Viable bajo estos supuestos':'Requiere revisar el presupuesto'}</Text><Text>Estimación, no garantía. No ejecuta operaciones.</Text></View>:null}{error?<Text accessibilityRole="alert">{error}</Text>:null}</View>;
}
