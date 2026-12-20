// Reply-To identifies the reply destination; From may be a form's authenticated relay.
export function replyTarget(message) {
  if (message.direction === 'in') {
    const address = typeof message.reply_to === 'string' ? message.reply_to.trim() : '';
    return address || message.from_addr || '';
  }
  return (message.to || []).map((address) => address.addr).filter(Boolean).join(', ');
}
