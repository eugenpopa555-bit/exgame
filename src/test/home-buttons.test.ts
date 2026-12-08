import {expect,it,beforeEach} from 'vitest';
import {readHomeButtons} from '@/lib/home-buttons';
beforeEach(()=>localStorage.clear());
it('both buttons are shown by default',()=>expect(readHomeButtons()).toEqual({social:false,calendar:false,sensi:false}));
it('each hide preference is independent',()=>{localStorage.setItem('ex-home-buttons',JSON.stringify({social:true,calendar:false}));expect(readHomeButtons()).toEqual({social:true,calendar:false,sensi:false});localStorage.setItem('ex-home-buttons',JSON.stringify({social:false,calendar:true}));expect(readHomeButtons()).toEqual({social:false,calendar:true,sensi:false});});
it('malformed preferences cannot accidentally hide buttons',()=>{localStorage.setItem('ex-home-buttons','broken');expect(readHomeButtons()).toEqual({social:false,calendar:false,sensi:false});});
