import React from 'react';
import {Text} from 'react-native';
import {Field,useT,s} from './ui';
export default function OrderFields({draft,onChange,creating=true,errors={},locked=false}){const t=useT();const field=(key,label,props={})=><Field key={key} testID={key} label={label} value={draft[key]} error={errors[key]} editable={!locked} onChange={v=>onChange({...draft,[key]:v})} {...props}/>;
return <><Text style={s.small}>{t('వస్త్రం: బ్లౌజ్ · కొలతలు అంగుళాల్లో · డబ్బు రూపాయల్లో','Garment: Blouse · Measurements in inches · Currency INR')}</Text>
{field('customer',t('కస్టమర్ పేరు *','Customer name *'),{maxLength:100})}
{field('phone',t('ఫోన్ నంబర్ *','Phone number *'),{keyboardType:'phone-pad',maxLength:25})}
<Text style={s.small}>{t('7 నుంచి 15 అంకెలు. దేశ కోడ్ ఐచ్ఛికం.','Enter 7-15 digits; country code is optional.')}</Text>
{[['bust','ఛాతీ','Bust'],['waist','నడుము','Waist'],['shoulder','భుజం','Shoulder'],['length','బ్లౌజ్ పొడవు','Blouse length']].map(([k,te,en])=>field(k,t(te,en)+' (in) *',{number:true,maxLength:5}))}
{field('quotedPrice',t('మొత్తం ధర ₹ *','Total order price ₹ *'),{number:true,maxLength:10})}
{creating&&field('advance',t('అడ్వాన్స్ ₹ * (లేకపోతే 0)','Advance ₹ * (0 if none)'),{number:true,maxLength:10})}
{field('deliveryDate',t('డెలివరీ తేదీ * (YYYY-MM-DD)','Delivery date * (YYYY-MM-DD)'),{placeholder:'2026-12-25',maxLength:10,autoCapitalize:'none'})}
{field('notes',t('గమనికలు','Notes'),{multiline:true,maxLength:2000})}</>;}
