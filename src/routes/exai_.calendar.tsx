import { lazy, Suspense } from 'react';
import { createFileRoute } from '@tanstack/react-router';
const CalendarPage=lazy(()=>import('@/components/exai/CalendarPage'));
export const Route=createFileRoute('/exai_/calendar')({staticData:{sitemap:false},head:()=>({meta:[{title:'Calendar · EX AI'},{name:'description',content:'Calendar personal EX AI: evenimente și mementouri.'},{name:'robots',content:'noindex, nofollow'},{property:'og:title',content:'Calendar · EX AI'},{property:'og:description',content:'Calendar personal EX AI: evenimente și mementouri.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}]}),component:()=> <Suspense fallback={<div className="exai" aria-busy="true"/>}><CalendarPage/></Suspense>});
