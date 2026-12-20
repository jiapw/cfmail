import test from 'node:test';
import assert from 'node:assert/strict';
import { replyTarget } from '../public/assets/mail-reply.js';

test('incoming form replies go to the visitor rather than the authenticated relay', () => {
  assert.equal(replyTarget({direction:'in',from_addr:'contact@notify.viedas.com',reply_to:'visitor@example.com'}),'visitor@example.com');
});

test('incoming mail without a usable Reply-To retains the original From destination', () => {
  for (const reply_to of [null,undefined,'','  ']) {
    assert.equal(replyTarget({direction:'in',from_addr:'sender@example.com',reply_to}),'sender@example.com');
  }
});

test('outgoing mail replies still address the original recipients', () => {
  assert.equal(replyTarget({direction:'out',from_addr:'contact@viedas.com',reply_to:'ignored@example.com',to:[{addr:'one@example.com'},{addr:'two@example.com'}]}),'one@example.com, two@example.com');
});
