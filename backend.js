async function handleMessage(client, msg) {
  const decryptMedia = async (type, extension, defaultMime) => {
    try {
      const buffer = await client.decryptFile(msg);
      return {
        type,
        filename: msg.filename || `${msg.id}.${extension}`,
        mimetype: msg.mimetype || defaultMime,
        size: msg.fileSize || buffer.length,
        base64: buffer.toString('base64'),
      };
    } catch {
      return null;
    }
  };

  const base = {
    id: msg.id,
    from: msg.from,
    to: msg.to,
    senderId: msg.sender?.id || '',
    senderName: msg.sender?.name || msg.notifyName || '',
    senderPushname: msg.sender?.pushname || '',
    timestamp: msg.timestamp,
    isFromMe: Boolean(msg.isFromMe),
    isGroupMsg: Boolean(msg.isGroupMsg),
    type: msg.type || 'text',
    body: msg.body || '',
    hasMedia: Boolean(msg.isMedia || msg.mimetype),
    quotedMsg: null,
    media: null,
    location: null,
    contact: null,
    reaction: null,
    buttonResponse: null,
    listResponse: null,
    product: null,
  };

  if (msg.quotedMsg) {
    base.quotedMsg = await handleMessage(client, msg.quotedMsg);
  }

  if (base.hasMedia) {
    switch (msg.type) {
      case 'image':
        base.media = await decryptMedia('image', 'jpg', 'image/jpeg');
        break;
      case 'video':
        base.media = await decryptMedia('video', 'mp4', 'video/mp4');
        break;
      case 'audio':
      case 'ptt':
        base.media = await decryptMedia('audio', 'ogg', 'audio/ogg');
        break;
      case 'document':
        base.media = await decryptMedia('document', 'bin', 'application/octet-stream');
        break;
      case 'sticker':
        base.media = await decryptMedia('sticker', 'webp', 'image/webp');
        break;
      default:
        base.media = await decryptMedia(msg.type, 'bin', 'application/octet-stream');
        break;
    }
  } else {
    switch (msg.type) {
      case 'location':
        base.type = 'location';
        base.location = {
          latitude: msg.lat || null,
          longitude: msg.lng || null,
          description: msg.loc || '',
        };
        base.body = msg.loc || '';
        break;

      case 'vcard':
      case 'multi_vcard':
        base.type = 'contact';
        base.contact = {
          vcard: msg.body || '',
          contacts: msg.contacts || [],
        };
        break;

      case 'reaction':
        base.type = 'reaction';
        base.reaction = {
          emoji: msg.reaction || '',
          messageId: msg.reactionMessageId || null,
        };
        break;

      case 'buttons_response':
        base.type = 'buttons_response';
        base.buttonResponse = {
          selectedId: msg.selectedButtonId || null,
          selectedText: msg.selectedButtonText || null,
        };
        break;

      case 'list_response':
        base.type = 'list_response';
        base.listResponse = {
          selectedRowId: msg.selectedRowId || null,
          selectedRowTitle: msg.selectedRowTitle || null,
          selectedRowDescription: msg.selectedRowDescription || null,
        };
        break;

      case 'product':
        base.type = 'product';
        base.product = msg.product || null;
        break;

      default:
        base.type = 'text';
        base.body = msg.body || '';
        break;
    }
  }

  if (base.isGroupMsg && msg.groupMetadata) {
    base.groupMetadata = {
      id: msg.groupMetadata.id || '',
      subject: msg.groupMetadata.subject || '',
      description: msg.groupMetadata.desc || '',
      owner: msg.groupMetadata.owner || '',
      creation: msg.groupMetadata.creation || null,
      participants: (msg.groupMetadata.participants || []).map(p => ({
        id: p.id,
        isAdmin: Boolean(p.isAdmin),
        isSuperAdmin: Boolean(p.isSuperAdmin),
      })),
    };
  }

  return base;
}

module.exports = { handleMessage };
