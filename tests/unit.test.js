import test from 'node:test';
import assert from 'node:assert/strict';
import { phone,password,leaveDates,dateOnly,email,pagination,username } from '../src/validation.js';

test('Indian and international numbers normalize consistently',()=>{
  assert.equal(phone('98765 43210'),'+919876543210');
  assert.equal(phone('+44 7700 900123'),'+447700900123');
  assert.throws(()=>phone('12345'));
});
test('Passwords enforce complexity, confirmation and the bcrypt byte limit',()=>{
  assert.equal(password('Strong!Pass123','Strong!Pass123'),'Strong!Pass123');
  assert.throws(()=>password('short','short'));
  assert.throws(()=>password('Strong!Pass123','different'));
  const long='Strong!Pass123'+'😀'.repeat(20);assert.throws(()=>password(long,long));
});
test('Impossible dates are rejected, including invalid leap days',()=>{
  assert.equal(dateOnly('2028-02-29'),'2028-02-29');
  assert.throws(()=>dateOnly('2027-02-29'));assert.throws(()=>dateOnly('2026-04-31'));
});
test('Leave duration is inclusive and checked across month boundaries',()=>{
  assert.equal(leaveDates('2030-01-31','2030-02-02',{allowPast:true}).days,3);
  assert.equal(leaveDates('2030-01-31','2030-01-31',{allowPast:true}).days,1);
  assert.throws(()=>leaveDates('2030-02-02','2030-01-31',{allowPast:true}));
  assert.throws(()=>leaveDates('2030-01-01','2030-02-28',{allowPast:true,maxDays:30}));
});
test('Past dates cannot be submitted under the default policy',()=>assert.throws(()=>leaveDates('2000-01-01','2000-01-02')));
test('Email and username normalization keeps lookup consistent',()=>{
  assert.equal(email(' Test@Example.COM '),'test@example.com');assert.equal(username('CSE.HOD'),'cse.hod');
  assert.throws(()=>email('invalid'));assert.throws(()=>username('a b'));
});
test('Pagination cannot request negative or unbounded result sizes',()=>{
  assert.deepEqual(pagination({page:'-3',limit:'999999'}),{page:1,limit:50,offset:0});
  assert.deepEqual(pagination({}),{page:1,limit:10,offset:0});
});
