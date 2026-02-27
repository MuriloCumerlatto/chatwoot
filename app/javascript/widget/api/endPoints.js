import { buildSearchParamsWithLocale } from '../helpers/urlParamsHelper';
import { generateEventParams } from './events';

const createConversation = params => {
  const referrerURL = window.referrerURL || '';
  const search = buildSearchParamsWithLocale(window.location.search);
  const safeParams = params || {};

  let content = safeParams.message;
  if (typeof content !== 'string') {
    content = content && typeof content === 'object' && typeof content.content === 'string' ? content.content : '';
  }

  return {
    url: `/api/v1/widget/conversations${search}`,
    params: {
      contact: {
        name: safeParams.fullName,
        email: safeParams.emailAddress,
        phone_number: safeParams.phoneNumber,
      },
      message: {
        content,
        timestamp: new Date().toString(),
        referer_url: referrerURL,
      },
      custom_attributes: safeParams.customAttributes,
    },
  };
};

const sendMessage = ({ conversationId, content, replyTo } = {}) => {
  const referrerURL = window.referrerURL || '';
  const search = buildSearchParamsWithLocale(window.location.search);
  const messagePayload = {
    message: {
      content,
      reply_to: replyTo,
      timestamp: new Date().toString(),
      referer_url: referrerURL,
    },
  };

  if (conversationId) {
    return {
      url: `/api/v1/widget/conversations/${conversationId}/messages${search}`,
      params: messagePayload,
    };
  }

  return {
    url: `/api/v1/widget/messages${search}`,
    params: messagePayload,
  };
};

const sendAttachment = ({ conversationId, attachment, replyTo = null } = {}) => {
  const { referrerURL = '' } = window;
  const timestamp = new Date().toString();
  const { file } = attachment || {};
  const search = buildSearchParamsWithLocale(window.location.search);

  const formData = new FormData();
  if (typeof file === 'string') {
    formData.append('message[attachments][]', file);
  } else if (file) {
    formData.append('message[attachments][]', file, file.name);
  }

  formData.append('message[referer_url]', referrerURL);
  formData.append('message[timestamp]', timestamp);
  formData.append('message[content]', '');

  if (replyTo !== null && replyTo !== undefined) {
    formData.append('message[reply_to]', replyTo);
  }

  if (conversationId) {
    return {
      url: `/api/v1/widget/conversations/${conversationId}/messages${search}`,
      params: formData,
    };
  }

  return {
    url: `/api/v1/widget/messages${search}`,
    params: formData,
  };
};

const getConversation = ({ conversationId, before, after } = {}) => {
  const search = buildSearchParamsWithLocale(window.location.search);

  if (conversationId) {
    return {
      url: `/api/v1/widget/conversations/${conversationId}/messages${search}`,
      params: { before, after },
    };
  }

  return {
    url: `/api/v1/widget/messages${search}`,
    params: { before, after },
  };
};

const updateMessage = id => ({
  url: `/api/v1/widget/messages/${id}${window.location.search}`,
});

const getAvailableAgents = token => ({
  url: '/api/v1/widget/inbox_members',
  params: {
    website_token: token,
  },
});
const getCampaigns = token => ({
  url: '/api/v1/widget/campaigns',
  params: {
    website_token: token,
  },
});
const triggerCampaign = ({ websiteToken, campaignId, customAttributes }) => ({
  url: '/api/v1/widget/events',
  data: {
    name: 'campaign.triggered',
    event_info: {
      campaign_id: campaignId,
      custom_attributes: customAttributes,
      ...generateEventParams(),
    },
  },
  params: {
    website_token: websiteToken,
  },
});

const getMostReadArticles = (slug, locale) => ({
  url: `/hc/${slug}/${locale}/articles.json`,
  params: {
    page: 1,
    sort: 'views',
    status: 1,
    per_page: 6,
  },
});

export default {
  createConversation,
  sendMessage,
  sendAttachment,
  getConversation,
  updateMessage,
  getAvailableAgents,
  getCampaigns,
  triggerCampaign,
  getMostReadArticles,
};
