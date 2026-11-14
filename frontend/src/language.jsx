import { createContext, useContext } from 'react';
export const Language = createContext('te');
export function useT() {
  const language = useContext(Language);
  return (te, en) => language === 'en' ? en : te;
}
export const englishStatus = { RECEIVED: 'Received', IN_PROGRESS: 'In progress', READY: 'Ready', DELIVERED: 'Delivered', CANCELLED: 'Cancelled' };
export const englishMeasurements = { bust: 'Bust', waist: 'Waist', shoulder: 'Shoulder', length: 'Blouse length' };
export function useDate() {
  const language = useContext(Language);
  return (date) => new Intl.DateTimeFormat(language === 'te' ? 'te-IN' : 'en-IN', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(date + 'T00:00:00Z'));
}
