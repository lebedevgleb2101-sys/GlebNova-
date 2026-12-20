
// =====================================
// NOVA — MESSENGER 1.0
// AUTH + REAL MESSAGES + REALTIME
// =====================================

const SUPABASE_URL = 'https://eepthcmoabbwhvwgvyff.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVlcHRoY21vYWJid2h2d2d2eWZmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc3MDYxMzIsImV4cCI6MjExMzI4MjEzMn0.Hvyz-lpQDTPItn4sm0F4yk7NX10ivrQp1YzpcKgcL50';

let supabaseClient = null;
let balance = 0;
let currentUser = null;
let currentChat = null;
let authMode = 'register';
let realtimeChannel = null;
let realtimeUserId = null;

// =====================================
// NOTIFICATIONS
// =====================================

function notify(message) {
  const toast = document.getElementById('toast');
  if (!toast) return;

  toast.textContent = message;
  toast.classList.add('show');

  clearTimeout(window.novaToastTimer);

  window.novaToastTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, 3000);
}

// =====================================
// SUPABASE
// =====================================

function initSupabase() {
  if (
    !SUPABASE_URL.startsWith('https://') ||
    SUPABASE_KEY.includes('ВСТАВЬ_')
  ) {
    notify('Проверь настройки Supabase');
    return;
  }

  if (!window.supabase) {
    notify('Не удалось загрузить Supabase');
    return;
  }

  try {
    supabaseClient = window.supabase.createClient(
      SUPABASE_URL,
      SUPABASE_KEY
    );

    checkSession();

    supabaseClient.auth.onAuthStateChange((event, session) => {
      if (session?.user) {
        setTimeout(() => loadProfile(session.user), 0);
      } else if (event === 'SIGNED_OUT') {
        clearProfile();
      }
    });

    console.log('NOVA Supabase connected');

  } catch (error) {
    console.error(error);
    notify('Ошибка подключения Supabase');
  }
}

// =====================================
// SESSION
// =====================================

async function checkSession() {
  if (!supabaseClient) return;

  const { data, error } =
    await supabaseClient.auth.getSession();

  if (error) {
    console.error(error);
    return;
  }

  if (data.session?.user) {
    await loadProfile(data.session.user);
  }
}

// =====================================
// PROFILE
// =====================================

async function loadProfile(user) {
  if (!supabaseClient || !user) return;

  const { data, error } = await supabaseClient
    .from('profiles')
    .select('id, display_name, username, balance')
    .eq('id', user.id)
    .maybeSingle();

  if (error) {
    console.error('Profile error:', error);
    notify('Не удалось загрузить профиль');
    return;
  }

  if (!data) {
    notify('Профиль ещё создаётся');
    return;
  }

  currentUser = user;
  balance = Number(data.balance) || 0;

  document.getElementById('profileName').textContent =
    data.display_name || 'Пользователь';

  document.getElementById('profileUsername').textContent =
    '@' + (data.username || '');

  document.getElementById('profileAvatar').textContent =
    (data.display_name || 'N').charAt(0).toUpperCase();

  document.getElementById('profileId').textContent =
    'NOVA ID · #' + user.id.slice(0, 8).toUpperCase();

  document.getElementById('logoutButton').style.display = 'block';

  updateBalance();

  setupRealtime();
  loadChatContacts();

  console.log('NOVA profile loaded');
}

function clearProfile() {
  currentUser = null;
  currentChat = null;
  balance = 0;

  if (realtimeChannel) {
    supabaseClient.removeChannel(realtimeChannel);
    realtimeChannel = null;
    realtimeUserId = null;
  }

  updateBalance();

  document.getElementById('profileName').textContent = 'Гость';
  document.getElementById('profileUsername').textContent = '@guest';
  document.getElementById('profileAvatar').textContent = 'N';

  document.getElementById('profileId').textContent =
    'NOVA ID · Не авторизован';

  document.getElementById('logoutButton').style.display = 'none';

  document.getElementById('chatList').innerHTML =
    '<p class="empty-chats">Войди, чтобы пользоваться чатами</p>';

  document.getElementById('messages').innerHTML = '';
}

function updateBalance() {
  const formatted = balance.toLocaleString('ru-RU');

  document.getElementById('headerBalance').textContent = formatted;
  document.getElementById('profileBalance').textContent =
    formatted + ' НОВ';

  document.getElementById('giftBalance').textContent = formatted;
}

// =====================================
// AUTH MODE
// =====================================

function toggleAuthMode() {
  const registerForm = document.getElementById('registerForm');
  const loginForm = document.getElementById('loginForm');
  const title = document.getElementById('authTitle');
  const description = document.getElementById('authDescription');
  const switchButton = document.getElementById('authSwitch');

  if (authMode === 'register') {
    authMode = 'login';

    registerForm.style.display = 'none';
    loginForm.style.display = 'flex';

    title.innerHTML = 'С возвращением<br><span>в NOVA.</span>';
    description.textContent = 'Войди в свой аккаунт.';

    switchButton.textContent =
      'Нет аккаунта? Зарегистрироваться';

  } else {
    authMode = 'register';

    loginForm.style.display = 'none';
    registerForm.style.display = 'flex';

    title.innerHTML = 'Создай свой<br><span>аккаунт.</span>';
    description.textContent =
      'Твой мир и твои люди начинаются здесь.';

    switchButton.textContent = 'Уже есть аккаунт? Войти';
  }
}

// =====================================
// REGISTRATION
// =====================================

async function registerUser(event) {
  event.preventDefault();

  if (!supabaseClient) {
    notify('Supabase не подключён');
    return;
  }

  const name = document.getElementById('regName').value.trim();

  const username = document.getElementById('regUsername')
    .value.trim().replace(/^@/, '').toLowerCase();

  const email = document.getElementById('regEmail').value.trim();
  const password = document.getElementById('regPassword').value;

  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    notify('Username: 3–20 символов');
    return;
  }

  if (name.length < 2) {
    notify('Введи имя профиля');
    return;
  }

  const button = document.querySelector(
    '#registerForm button[type="submit"]'
  );

  button.disabled = true;
  button.textContent = 'Создаём аккаунт...';

  try {
    const { data, error } = await supabaseClient.auth.signUp({
      email,
      password,
      options: {
        data: {
          display_name: name,
          username: username
        }
      }
    });

    if (error) throw error;

    if (data.session) {
      await loadProfile(data.user);
      notify('Аккаунт NOVA создан!');
      showPage('profile');
    } else {
      notify('Проверь почту и подтверди email');
      document.getElementById('registerForm').reset();
    }

  } catch (error) {
    console.error(error);

    if (error.message?.toLowerCase().includes('duplicate')) {
      notify('Этот username уже занят');
    } else if (
      error.message?.toLowerCase().includes('already registered')
    ) {
      notify('Этот email уже зарегистрирован');
    } else {
      notify(error.message || 'Ошибка регистрации');
    }

  } finally {
    button.disabled = false;
    button.textContent = 'Создать аккаунт →';
  }
}

// =====================================
// LOGIN
// =====================================

async function loginUser(event) {
  event.preventDefault();

  if (!supabaseClient) {
    notify('Supabase не подключён');
    return;
  }

  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;

  const button = document.querySelector(
    '#loginForm button[type="submit"]'
  );

  button.disabled = true;
  button.textContent = 'Входим...';

  try {
    const { data, error } =
      await supabaseClient.auth.signInWithPassword({
        email,
        password
      });

    if (error) throw error;

    await loadProfile(data.user);

    notify('Вход выполнен!');
    showPage('chats');

    document.getElementById('loginForm').reset();

  } catch (error) {
    console.error(error);

    if (error.message?.toLowerCase().includes('email not confirmed')) {
      notify('Сначала подтверди email');
    } else {
      notify('Неверный email или пароль');
    }

  } finally {
    button.disabled = false;
    button.textContent = 'Войти в NOVA →';
  }
}

// =====================================
// LOGOUT
// =====================================

async function logoutUser() {
  if (!supabaseClient) return;

  const { error } = await supabaseClient.auth.signOut();

  if (error) {
    notify('Не удалось выйти');
    console.error(error);
    return;
  }

  clearProfile();
  notify('Ты вышел из аккаунта');

  showPage('chats');
}

// =====================================
// NAVIGATION
// =====================================


function showPage(page) {
  const pages = document.querySelectorAll('.page');
  const target = document.getElementById(page);

  if (!target) {
    console.error('NOVA: страница не найдена:', page);
    notify('Раздел не найден');
    return;
  }

  // Переключаем страницы
  pages.forEach(section => {
    section.classList.remove('active');
  });

  target.classList.add('active');

  // Обновляем нижнюю навигацию
  document.querySelectorAll('[data-page]').forEach(button => {
    button.classList.toggle(
      'active',
      button.dataset.page === page
    );
  });

  // Возвращаем страницу к началу
  window.scrollTo({
    top: 0,
    behavior: 'instant'
  });

  // Обновляем чаты
  if (page === 'chats' && currentUser) {
    loadChatContacts();
  }
}

// =====================================
// REALTIME
// =====================================

function setupRealtime() {
  if (!currentUser || !supabaseClient) return;

  if (realtimeUserId === currentUser.id && realtimeChannel) {
    return;
  }

  if (realtimeChannel) {
    supabaseClient.removeChannel(realtimeChannel);
  }

  realtimeUserId = currentUser.id;

  realtimeChannel = supabaseClient
    .channel('nova-messages-' + currentUser.id)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'messages'
      },
      payload => {
        const message = payload.new || payload.old;

        if (!message) return;

        const belongsToUser =
          message.sender_id === currentUser.id ||
          message.receiver_id === currentUser.id;

        if (!belongsToUser) return;

        loadChatContacts();

        if (
          currentChat &&
          (
            message.sender_id === currentChat.id ||
            message.receiver_id === currentChat.id
          )
        ) {
          loadMessages();
        }
      }
    )
    .subscribe(status => {
      console.log('NOVA Realtime:', status);
    });
}

// =====================================
// CHAT LIST
// =====================================

async function loadChatContacts() {
  if (!currentUser || !supabaseClient) return;

  const { data, error } =
    await supabaseClient.rpc('get_chat_contacts');

  if (error) {
    console.error('Contacts error:', error);
    notify('Не удалось загрузить чаты');
    return;
  }

  renderChatList(data || []);
}

function renderChatList(contacts) {
  const list = document.getElementById('chatList');
  list.innerHTML = '';

  if (!contacts.length) {
    list.innerHTML =
      '<p class="empty-chats">Пока нет переписок. Найди пользователя выше.</p>';
    return;
  }

  contacts.forEach(contact => {
    const button = document.createElement('button');
    button.className = 'chat-item';

    const avatar = document.createElement('div');
    avatar.className = 'chat-avatar purple';
    avatar.textContent =
      (contact.display_name || 'N').charAt(0).toUpperCase();

    const info = document.createElement('div');
    info.className = 'chat-info';

    const name = document.createElement('b');
    name.textContent = contact.display_name || 'Пользователь';

    const preview = document.createElement('p');
    preview.textContent = contact.last_message || '@' + contact.username;

    info.append(name, preview);

    const time = document.createElement('div');
    time.className = 'chat-time';

    if (contact.last_message_at) {
      time.textContent = new Date(
        contact.last_message_at
      ).toLocaleTimeString('ru-RU', {
        hour: '2-digit',
        minute: '2-digit'
      });
    }

    button.append(avatar, info, time);

    button.addEventListener('click', () => {
      openChat({
        id: contact.user_id,
        display_name: contact.display_name,
        username: contact.username
      });
    });

    list.appendChild(button);
  });
}

// =====================================
// USER SEARCH
// =====================================

function filterChats() {
  clearTimeout(window.novaSearchTimer);

  const input = document.getElementById('chatSearch');
  const query = input.value.trim().replace(/^@/, '');

  if (!query) {
    if (currentUser) loadChatContacts();
    return;
  }

  window.novaSearchTimer = setTimeout(() => {
    searchUsers(query);
  }, 350);
}

async function searchUsers(query) {
  if (!currentUser) {
    notify('Сначала войди в аккаунт');
    return;
  }

  const list = document.getElementById('chatList');

  if (query.length < 2) {
    list.innerHTML =
      '<p class="empty-chats">Введи минимум 2 символа</p>';
    return;
  }

  list.innerHTML =
    '<p class="empty-chats">Ищем пользователей...</p>';

  const { data, error } = await supabaseClient.rpc(
    'search_profiles',
    { search_term: query }
  );

  if (error) {
    console.error('Search error:', error);
    list.innerHTML =
      '<p class="empty-chats">Ошибка поиска пользователей</p>';
    return;
  }

  list.innerHTML = '';

  if (!data || !data.length) {
    list.innerHTML =
      '<p class="empty-chats">Пользователи не найдены</p>';
    return;
  }

  data.forEach(user => {
    const button = document.createElement('button');
    button.className = 'chat-item';

    const avatar = document.createElement('div');
    avatar.className = 'chat-avatar purple';
    avatar.textContent =
      (user.display_name || 'N').charAt(0).toUpperCase();

    const info = document.createElement('div');
    info.className = 'chat-info';

    const name = document.createElement('b');
    name.textContent = user.display_name || 'Пользователь';

    const username = document.createElement('p');
    username.textContent = '@' + user.username;

    info.append(name, username);

    const label = document.createElement('div');
    label.className = 'chat-time';
    label.textContent = 'Написать';

    button.append(avatar, info, label);

    button.addEventListener('click', () => {
      openChat(user);
    });

    list.appendChild(button);
  });
}

// =====================================
// OPEN CHAT
// =====================================

async function openChat(user) {
  if (!currentUser) {
    notify('Сначала войди в аккаунт');
    return;
  }

  if (typeof user === 'string') {
    notify('Найди пользователя через поиск');
    return;
  }

  if (!user || user.id === currentUser.id) return;

  currentChat = {
    id: user.id,
    display_name: user.display_name,
    username: user.username
  };

  document.getElementById('detailName').textContent =
    user.display_name || 'Пользователь';

  document.getElementById('detailAvatar').textContent =
    (user.display_name || 'N').charAt(0).toUpperCase();

  document.getElementById('messages').innerHTML = '';

  showPage('chatDetail');

  await loadMessages();
}

// =====================================
// LOAD MESSAGE HISTORY
// =====================================

async function loadMessages() {
  if (!currentUser || !currentChat) return;

  const { data, error } = await supabaseClient
    .from('messages')
    .select('id, sender_id, receiver_id, content, created_at')
    .or(
      `and(sender_id.eq.${currentUser.id},receiver_id.eq.${currentChat.id}),and(sender_id.eq.${currentChat.id},receiver_id.eq.${currentUser.id})`
    )
    .order('created_at', { ascending: true });

  if (error) {
    console.error('Messages error:', error);
    notify('Не удалось загрузить сообщения');
    return;
  }

  const container = document.getElementById('messages');
  container.innerHTML = '';

  (data || []).forEach(message => {
    renderMessage(message);
  });

  container.scrollTop = container.scrollHeight;
}

// =====================================
// RENDER MESSAGE
// =====================================

function renderMessage(message) {
  const container = document.getElementById('messages');

  const bubble = document.createElement('div');

  bubble.className =
    message.sender_id === currentUser.id
      ? 'bubble sent'
      : 'bubble received';

  bubble.textContent = message.content;

  container.appendChild(bubble);
}

// =====================================
// SEND MESSAGE
// =====================================

async function sendMessage(event) {
  event.preventDefault();

  if (!currentUser) {
    notify('Сначала войди в аккаунт');
    return;
  }

  if (!currentChat) {
    notify('Сначала открой чат');
    return;
  }

  const input = document.getElementById('messageInput');
  const message = input.value.trim();

  if (!message) return;

  if (message.length > 5000) {
    notify('Сообщение слишком длинное');
    return;
  }

  const button = document.querySelector('.message-form button');

  button.disabled = true;

  try {
    const { error } = await supabaseClient
      .from('messages')
      .insert({
        sender_id: currentUser.id,
        receiver_id: currentChat.id,
        content: message
      });

    if (error) throw error;

    input.value = '';

    await loadMessages();
    await loadChatContacts();

  } catch (error) {
    console.error('Send error:', error);
    notify('Не удалось отправить сообщение');

  } finally {
    button.disabled = false;
    input.focus();
  }
}

// =====================================
// GIFTS
// =====================================

function buyGift(name, price) {
  notify('Покупка подарков пока не подключена');
}

// =====================================
// START
// =====================================

document.addEventListener('DOMContentLoaded', () => {
  updateBalance();
  initSupabase();

  console.log('NOVA Messenger 1.0 loaded');
});

// =====================================
// NOVA — CHANNELS MODULE
// CREATE + LOAD + SUBSCRIBE
// =====================================

let novaChannels = [];

const NOVA_CHANNELS_BUCKET = 'channel-media';

// =====================================
// LOAD CHANNELS
// =====================================

async function loadChannels() {
  const list = document.getElementById('channelList');

  if (!list) return;

  if (!currentUser || !supabaseClient) {
    list.innerHTML =
      '<p class="empty-chats">Войди в аккаунт, чтобы пользоваться каналами.</p>';
    return;
  }

  list.innerHTML =
    '<p class="empty-chats">Загружаем каналы...</p>';

  try {
    const { data, error } = await supabaseClient
      .from('channels')
      .select('id, owner_id, title, description, visibility, created_at')
      .order('created_at', { ascending: false });

    if (error) throw error;

    const { data: memberships, error: memberError } =
      await supabaseClient
        .from('channel_members')
        .select('channel_id, role')
        .eq('user_id', currentUser.id);

    if (memberError) throw memberError;

    const memberMap = {};

    (memberships || []).forEach(member => {
      memberMap[member.channel_id] = member.role;
    });

    novaChannels = (data || []).map(channel => ({
      ...channel,
      myRole: memberMap[channel.id] || null
    }));

    renderChannels(novaChannels);

  } catch (error) {
    console.error('NOVA channels load error:', error);

    list.innerHTML =
      '<p class="empty-chats">Не удалось загрузить каналы.</p>';

    notify('Ошибка загрузки каналов');
  }
}

// =====================================
// RENDER CHANNELS
// =====================================

function renderChannels(channels) {
  const list = document.getElementById('channelList');

  if (!list) return;

  list.innerHTML = '';

  if (!channels.length) {
    list.innerHTML =
      '<p class="empty-chats">Каналов пока нет. Создай первый!</p>';
    return;
  }

  channels.forEach(channel => {
    const card = document.createElement('div');
    card.className = 'channel-card';

    const avatar = document.createElement('div');
    avatar.className = 'chat-avatar gold';
    avatar.textContent =
      (channel.title || 'N').charAt(0).toUpperCase();

    const info = document.createElement('div');
    info.className = 'chat-info';

    const title = document.createElement('b');
    title.textContent = channel.title;

    const description = document.createElement('p');
    description.textContent =
      channel.description || 'Канал NOVA';

    const type = document.createElement('small');
    type.textContent =
      channel.visibility === 'public'
        ? 'Публичный канал'
        : 'Приватный канал';

    info.append(title, description, type);

    card.append(avatar, info);

    const isMember = Boolean(channel.myRole);
    const isOwner = channel.owner_id === currentUser.id;

    if (isOwner) {
      const adminLabel = document.createElement('span');
      adminLabel.className = 'channel-role';
      adminLabel.textContent = 'Админ';
      card.append(adminLabel);
    } else if (isMember) {
      const memberLabel = document.createElement('span');
      memberLabel.className = 'channel-role';
      memberLabel.textContent = 'Подписан';
      card.append(memberLabel);
    } else if (channel.visibility === 'public') {
      const joinButton = document.createElement('button');
      joinButton.type = 'button';
      joinButton.className = 'channel-join-btn';
      joinButton.textContent = 'Подписаться';

      joinButton.addEventListener('click', async () => {
        await joinChannel(channel.id);
      });

      card.append(joinButton);
    }

    list.append(card);
  });
}

// =====================================
// SEARCH CHANNELS
// =====================================

function filterChannels() {
  const input = document.getElementById('channelSearch');

  if (!input) return;

  const query = input.value.trim().toLowerCase();

  const filtered = novaChannels.filter(channel =>
    channel.title.toLowerCase().includes(query) ||
    (channel.description || '').toLowerCase().includes(query)
  );

  renderChannels(filtered);
}

// =====================================
// CREATE CHANNEL
// =====================================

async function createChannel(event) {
  event.preventDefault();

  if (!currentUser || !supabaseClient) {
    notify('Сначала войди в аккаунт');
    return;
  }

  const titleInput = document.getElementById('channelTitle');
  const descriptionInput =
    document.getElementById('channelDescription');

  const title = titleInput.value.trim();
  const description = descriptionInput.value.trim();

  const visibility = document.querySelector(
    'input[name="channelVisibility"]:checked'
  )?.value || 'public';

  if (!title) {
    notify('Введи название канала');
    return;
  }

  const button = document.querySelector(
    '#channelCreateForm button[type="submit"]'
  );

  button.disabled = true;
  button.textContent = 'Создаём канал...';

  try {
    const { data, error } = await supabaseClient
      .from('channels')
      .insert({
        owner_id: currentUser.id,
        title,
        description,
        visibility
      })
      .select()
      .single();

    if (error) throw error;

    document.getElementById('channelCreateForm').reset();

    notify('Канал успешно создан!');

    await loadChannels();

    showPage('channels');

    console.log('NOVA channel created:', data.id);

  } catch (error) {
    console.error('NOVA create channel error:', error);
    notify(error.message || 'Не удалось создать канал');

  } finally {
    button.disabled = false;
    button.textContent = 'Создать канал →';
  }
}

// =====================================
// JOIN PUBLIC CHANNEL
// =====================================

async function joinChannel(channelId) {
  if (!currentUser || !supabaseClient) {
    notify('Сначала войди в аккаунт');
    return;
  }

  try {
    const { error } = await supabaseClient
      .from('channel_members')
      .insert({
        channel_id: channelId,
        user_id: currentUser.id,
        role: 'subscriber'
      });

    if (error) {
      if (error.code === '23505') {
        notify('Ты уже подписан на этот канал');
      } else {
        throw error;
      }

      return;
    }

    notify('Ты подписался на канал!');

    await loadChannels();

  } catch (error) {
    console.error('NOVA channel join error:', error);
    notify('Не удалось подписаться на канал');
  }
}

console.log('NOVA Channels module loaded');

// =====================================
// NOVA — VOICE MESSAGES
// =====================================

let novaRecorder = null;
let novaAudioChunks = [];
let novaVoiceBlob = null;
let novaVoiceStream = null;
let novaRecordingStarted = 0;
let novaRecordingTimer = null;
let novaRecordingCancelled = false;
let novaPreviewUrl = null;

const NOVA_VOICE_BUCKET = 'voice-messages';

// =====================================
// RECORDING
// =====================================

async function novaStartRecording() {
  if (!currentUser || !currentChat) {
    notify('Сначала открой чат');
    return;
  }

  if (!navigator.mediaDevices?.getUserMedia ||
      !window.MediaRecorder) {
    notify('Запись аудио не поддерживается браузером');
    return;
  }

  try {
    novaVoiceStream = await navigator.mediaDevices.getUserMedia({
      audio: true
    });

    const formats = [
      'audio/mp4',
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus'
    ];

    let options = {};

    for (const format of formats) {
      if (MediaRecorder.isTypeSupported(format)) {
        options.mimeType = format;
        break;
      }
    }

    novaRecorder = new MediaRecorder(
      novaVoiceStream,
      options
    );

    novaAudioChunks = [];
    novaVoiceBlob = null;
    novaRecordingCancelled = false;

    novaRecorder.ondataavailable = event => {
      if (event.data.size > 0) {
        novaAudioChunks.push(event.data);
      }
    };

    novaRecorder.onstop = () => {
      novaVoiceStream?.getTracks().forEach(track => track.stop());
      novaVoiceStream = null;

      if (novaRecordingCancelled) {
        novaAudioChunks = [];
        return;
      }

      novaVoiceBlob = new Blob(novaAudioChunks, {
        type: novaRecorder.mimeType || 'audio/webm'
      });

      if (novaPreviewUrl) {
        URL.revokeObjectURL(novaPreviewUrl);
      }

      novaPreviewUrl = URL.createObjectURL(novaVoiceBlob);

      const preview = document.getElementById('voicePreview');
      preview.src = novaPreviewUrl;
      preview.hidden = false;

      document.getElementById('voiceTimer').textContent =
        novaFormatDuration(novaVoiceBlob.size > 0
          ? Math.floor((Date.now() - novaRecordingStarted) / 1000)
          : 0);

      document.getElementById('sendVoice').disabled = false;
      document.getElementById('voiceButton').textContent = '🎙';
    };

    novaRecorder.start(250);
    novaRecordingStarted = Date.now();

    const panel = document.getElementById('voiceRecorder');
    panel.hidden = false;

    document.getElementById('voicePreview').hidden = true;
    document.getElementById('sendVoice').disabled = true;
    document.getElementById('voiceButton').textContent = '■';

    novaUpdateRecordingTimer();

    novaRecordingTimer = setInterval(
      novaUpdateRecordingTimer,
      500
    );

    notify('Запись началась');

  } catch (error) {
    console.error('NOVA recording error:', error);
    notify('Не удалось получить доступ к микрофону');
  }
}

function novaUpdateRecordingTimer() {
  const seconds = Math.floor(
    (Date.now() - novaRecordingStarted) / 1000
  );

  document.getElementById('voiceTimer').textContent =
    novaFormatDuration(seconds);
}

function novaFormatDuration(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;

  return (
    String(minutes).padStart(2, '0') +
    ':' +
    String(remaining).padStart(2, '0')
  );
}

function novaStopRecording() {
  if (novaRecordingTimer) {
    clearInterval(novaRecordingTimer);
    novaRecordingTimer = null;
  }

  if (novaRecorder && novaRecorder.state === 'recording') {
    novaRecorder.stop();
  }
}

function novaCancelRecording() {
  novaRecordingCancelled = true;

  if (novaRecorder && novaRecorder.state === 'recording') {
    novaRecorder.stop();
  }

  if (novaRecordingTimer) {
    clearInterval(novaRecordingTimer);
    novaRecordingTimer = null;
  }

  if (novaVoiceStream) {
    novaVoiceStream.getTracks().forEach(track => track.stop());
    novaVoiceStream = null;
  }

  if (novaPreviewUrl) {
    URL.revokeObjectURL(novaPreviewUrl);
    novaPreviewUrl = null;
  }

  novaVoiceBlob = null;
  novaAudioChunks = [];

  document.getElementById('voiceRecorder').hidden = true;
  document.getElementById('voicePreview').hidden = true;
  document.getElementById('voicePreview').src = '';
  document.getElementById('voiceButton').textContent = '🎙';

  notify('Запись отменена');
}

// =====================================
// SEND VOICE
// =====================================

async function novaSendVoice() {
  if (!novaVoiceBlob || !currentUser || !currentChat) {
    notify('Нет записи для отправки');
    return;
  }

  const sendButton = document.getElementById('sendVoice');
  sendButton.disabled = true;
  sendButton.textContent = 'Отправка...';

  try {
    const mime = novaVoiceBlob.type || 'audio/webm';

    let extension = 'webm';

    if (mime.includes('mp4')) extension = 'm4a';
    else if (mime.includes('ogg')) extension = 'ogg';

    const fileName =
      Date.now() + '-' +
      Math.random().toString(36).slice(2) +
      '.' + extension;

    const path =
      currentUser.id + '/' +
      currentChat.id + '/' +
      fileName;

    const { error: uploadError } = await supabaseClient
      .storage
      .from(NOVA_VOICE_BUCKET)
      .upload(path, novaVoiceBlob, {
        contentType: mime,
        upsert: false
      });

    if (uploadError) throw uploadError;

    const { error: messageError } = await supabaseClient
      .from('messages')
      .insert({
        sender_id: currentUser.id,
        receiver_id: currentChat.id,
        content: 'Голосовое сообщение',
        message_type: 'voice',
        audio_path: path
      });

    if (messageError) throw messageError;

    novaCancelRecording();

    await loadMessages();
    await loadChatContacts();

    notify('Голосовое отправлено');

  } catch (error) {
    console.error('NOVA voice send error:', error);
    notify('Не удалось отправить голосовое');
  } finally {
    sendButton.disabled = false;
    sendButton.textContent = 'Отправить';
  }
}


/* =====================================
   NOVA — REACTIONS, DELETE, PHOTO VIEWER
===================================== */

const NOVA_REACTIONS = ['❤️', '👍', '😂', '🔥', '😮', '😢', '👎'];

async function novaAddReactions(targetColumn, targetId, parent, reload) {
  const { data, error } = await supabaseClient
    .from('message_reactions')
    .select('id, user_id, reaction')
    .eq(targetColumn, targetId);

  if (error) {
    console.error('Reaction load error:', error);
    return;
  }

  const bar = document.createElement('div');
  bar.className = 'nova-reactions';

  NOVA_REACTIONS.forEach(emoji => {
    const matching = (data || []).filter(r => r.reaction === emoji);
    const own = matching.some(r => r.user_id === currentUser.id);

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'nova-reaction' + (own ? ' active' : '');
    button.textContent = matching.length
      ? `${emoji} ${matching.length}`
      : emoji;

    button.addEventListener('click', async () => {
      button.disabled = true;

      try {
        if (own) {
          const { error } = await supabaseClient
            .from('message_reactions')
            .delete()
            .eq(targetColumn, targetId)
            .eq('user_id', currentUser.id)
            .eq('reaction', emoji);

          if (error) throw error;
        } else {
          const { error } = await supabaseClient
            .from('message_reactions')
            .insert({
              [targetColumn]: targetId,
              user_id: currentUser.id,
              reaction: emoji
            });

          if (error) throw error;
        }

        await reload();

      } catch (error) {
        console.error('Reaction error:', error);
        notify('Не удалось поставить реакцию');
        button.disabled = false;
      }
    });

    bar.appendChild(button);
  });

  parent.appendChild(bar);
}

async function novaDeleteMessage(messageId) {
  if (!confirm('Удалить это сообщение?')) return;

  const { error } = await supabaseClient
    .from('messages')
    .delete()
    .eq('id', messageId)
    .eq('sender_id', currentUser.id);

  if (error) {
    console.error(error);
    notify('Не удалось удалить сообщение');
    return;
  }

  notify('Сообщение удалено');
  await loadMessages();
  await loadChatContacts();
}

async function novaDeleteChannelPost(postId) {
  if (!currentChannel ||
      currentChannel.owner_id !== currentUser.id) return;

  if (!confirm('Удалить эту публикацию?')) return;

  const { error } = await supabaseClient
    .from('channel_posts')
    .delete()
    .eq('id', postId);

  if (error) {
    console.error(error);
    notify('Не удалось удалить публикацию');
    return;
  }

  notify('Публикация удалена');
  await loadChannelPosts(currentChannel.id);
}

function novaOpenPhoto(url) {
  const viewer = document.createElement('div');
  viewer.className = 'nova-photo-viewer';

  const close = document.createElement('button');
  close.className = 'nova-photo-close';
  close.type = 'button';
  close.textContent = '×';
  close.setAttribute('aria-label', 'Закрыть');

  const image = document.createElement('img');
  image.src = url;
  image.alt = 'Фотография';

  close.addEventListener('click', () => viewer.remove());

  viewer.addEventListener('click', event => {
    if (event.target === viewer) viewer.remove();
  });

  viewer.append(image, close);
  document.body.appendChild(viewer);
}

// =====================================
// LOAD VOICE HISTORY
// =====================================

loadMessages = async function() {
  if (!currentUser || !currentChat) return;

  const chatId = currentChat.id;

  const { data, error } = await supabaseClient
    .from('messages')
    .select('id, sender_id, receiver_id, content, created_at, message_type, audio_path')
    .or(
      `and(sender_id.eq.${currentUser.id},receiver_id.eq.${chatId}),and(sender_id.eq.${chatId},receiver_id.eq.${currentUser.id})`
    )
    .order('created_at', { ascending: true });

  if (error) {
    console.error('Messages error:', error);
    notify('Не удалось загрузить сообщения');
    return;
  }

  if (!currentChat || currentChat.id !== chatId) return;

  const container = document.getElementById('messages');
  container.innerHTML = '';

  for (const message of (data || [])) {
    await novaRenderMessage(message, container);
  }

  container.scrollTop = container.scrollHeight;
};

// =====================================
// RENDER TEXT AND VOICE
// =====================================

async function novaRenderMessage(message, container) {
  const bubble = document.createElement('div');

  const isSent = message.sender_id === currentUser.id;

  bubble.className = isSent
    ? 'bubble sent'
    : 'bubble received';

  if (message.message_type === 'voice' && message.audio_path) {
    bubble.classList.add('voice-bubble');

    const { data, error } = await supabaseClient
      .storage
      .from(NOVA_VOICE_BUCKET)
      .createSignedUrl(message.audio_path, 3600);

    if (error || !data?.signedUrl) {
      bubble.textContent = 'Голосовое сообщение недоступно';
      container.appendChild(bubble);
      return;
    }

    const label = document.createElement('span');
    label.className = 'voice-label';
    label.textContent = 'Голосовое сообщение';

    const audio = document.createElement('audio');
    audio.controls = true;
    audio.preload = 'metadata';
    audio.src = data.signedUrl;

    bubble.append(label, audio);

  } else {
    bubble.textContent = message.content || '';
  }

  container.appendChild(bubble);
}

// =====================================
// BUTTONS
// =====================================

document.addEventListener('DOMContentLoaded', () => {
  const voiceButton = document.getElementById('voiceButton');
  const cancelButton = document.getElementById('cancelVoice');
  const sendButton = document.getElementById('sendVoice');

  if (!voiceButton || !cancelButton || !sendButton) {
    console.error('NOVA: voice controls not found');
    return;
  }

  voiceButton.addEventListener('click', () => {
    if (novaRecorder && novaRecorder.state === 'recording') {
      novaStopRecording();
    } else {
      novaStartRecording();
    }
  });

  cancelButton.addEventListener('click', novaCancelRecording);
  sendButton.addEventListener('click', novaSendVoice);
});
// NOVA CHANNELS — QUICK PATCH

let currentChannel = null;

// Показываем каналы в разделе Чаты
async function updateChannelChats() {
  const box = document.getElementById('channelChatsList');
  if (!box || !currentUser || !supabaseClient) return;

  const { data, error } = await supabaseClient
    .from('channels')
    .select('id, owner_id, title, description')
    .order('created_at', { ascending: false });

  if (error) {
    console.error(error);
    return;
  }

  const { data: memberships, error: memberError } =
    await supabaseClient
      .from('channel_members')
      .select('channel_id')
      .eq('user_id', currentUser.id);

  if (memberError) {
    console.error(memberError);
    return;
  }

  const ids = new Set((memberships || []).map(x => x.channel_id));

  const mine = (data || []).filter(c =>
    c.owner_id === currentUser.id || ids.has(c.id)
  );

  box.innerHTML = '';

  if (!mine.length) {
    box.innerHTML = '<p class="empty-chats">Пока нет каналов.</p>';
    return;
  }

  mine.forEach(channel => {
    const button = document.createElement('button');
    button.className = 'chat-item';
    button.type = 'button';
    button.innerHTML = `
      <div class="chat-avatar gold">
        ${channel.title.charAt(0).toUpperCase()}
      </div>
      <div class="chat-info">
        <b></b>
        <p></p>
      </div>
    `;

    button.querySelector('b').textContent = channel.title;
    button.querySelector('p').textContent =
      channel.description || 'Канал NOVA';

    button.onclick = () => openChannel(channel.id);
    box.appendChild(button);
  });
}

// Открываем канал
async function openChannel(channelId) {
  const { data: channel, error } = await supabaseClient
    .from('channels')
    .select('*')
    .eq('id', channelId)
    .single();

  if (error || !channel) {
    notify('Не удалось открыть канал');
    return;
  }

  const { data: membership } = await supabaseClient
    .from('channel_members')
    .select('role')
    .eq('channel_id', channelId)
    .eq('user_id', currentUser.id)
    .maybeSingle();

  currentChannel = {
    ...channel,
    myRole: membership?.role || null
  };

  document.getElementById('channelDetailName').textContent =
    channel.title;

  document.getElementById('channelDetailDescription').textContent =
    channel.description || 'Канал NOVA';

  document.getElementById('channelDetailAvatar').textContent =
    channel.title.charAt(0).toUpperCase();

  const admin =
    channel.owner_id === currentUser.id ||
    membership?.role === 'admin';

  document.getElementById('channelAdminPanel').hidden = !admin;
  document.getElementById('channelSubscriberPanel').hidden = admin;

  showPage('channelDetail');
  await loadChannelPosts(channelId);
}

// Загружаем публикации

async function loadChannelPosts(channelId) {
  const box = document.getElementById('channelMessages');
  box.innerHTML = '<p class="empty-chats">Загружаем...</p>';

  const { data, error } = await supabaseClient
    .from('channel_posts')
    .select('*')
    .eq('channel_id', channelId)
    .order('created_at', { ascending: true });

  if (error) {
    console.error(error);
    box.innerHTML = '<p class="empty-chats">Ошибка загрузки.</p>';
    return;
  }

  box.innerHTML = '';

  if (!data || !data.length) {
    box.innerHTML =
      '<p class="empty-chats">Публикаций пока нет.</p>';
    return;
  }

  for (const post of data) {
    const item = document.createElement('div');
    item.className = 'message received';

    const bubble = document.createElement('div');
    bubble.className = 'message-bubble';

    if (post.content) {
      const text = document.createElement('p');
      text.textContent = post.content;
      bubble.appendChild(text);
    }

    if (post.post_type === 'photo' && post.media_path) {
      const { data: image, error: imageError } =
        await supabaseClient.storage
          .from('channel-media')
          .createSignedUrl(post.media_path, 3600);

      if (!imageError && image?.signedUrl) {
        const img = document.createElement('img');
        img.src = image.signedUrl;
        img.className = 'channel-post-image';
        img.alt = 'Фото публикации';

        img.addEventListener('click', () => {
          novaOpenPhoto(image.signedUrl);
        });

        bubble.appendChild(img);
      }
    }

    item.appendChild(bubble);
    box.appendChild(item);

    await novaAddReactions(
      'channel_post_id',
      post.id,
      bubble,
      () => loadChannelPosts(channelId)
    );

    if (
      currentUser &&
      currentChannel &&
      currentChannel.owner_id === currentUser.id
    ) {
      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.className = 'nova-delete-button';
      deleteButton.textContent = 'Удалить публикацию';

      deleteButton.addEventListener('click', () => {
        novaDeleteChannelPost(post.id);
      });

      bubble.appendChild(deleteButton);
    }
  }
}

// Публикуем текст или фото
async function sendChannelPost(event) {
  event.preventDefault();

  if (!currentChannel) return;

  const input = document.getElementById('channelPostInput');
  const photo = document.getElementById('channelPhotoInput');
  const file = photo.files[0];
  const content = input.value.trim();

  if (!content && !file) return;

  try {
    let type = 'text';
    let path = null;

    if (file) {
      type = 'photo';
      path = `${currentChannel.id}/${Date.now()}_${file.name}`;

      const { error: uploadError } = await supabaseClient.storage
        .from('channel-media')
        .upload(path, file);

      if (uploadError) throw uploadError;
    }

    const { error } = await supabaseClient
      .from('channel_posts')
      .insert({
        channel_id: currentChannel.id,
        author_id: currentUser.id,
        post_type: type,
        content,
        media_path: path
      });

    if (error) throw error;

    input.value = '';
    photo.value = '';

    await loadChannelPosts(currentChannel.id);
    notify('Публикация отправлена!');
  } catch (error) {
    console.error(error);
    notify(error.message || 'Ошибка публикации');
  }
}

// Обновляем список каналов после создания и входа
const oldCreateChannel = createChannel;

createChannel = async function(event) {
  await oldCreateChannel(event);
  await updateChannelChats();
};

console.log('NOVA quick channel patch loaded');

/* ================================
   NOVA — AUDIO / VIDEO CALLS
================================ */

let novaCall = {
  id: null,
  peerId: null,
  peerName: 'Пользователь',
  type: 'audio',
  status: 'idle',
  pc: null,
  localStream: null,
  remoteStream: null,
  muted: false,
  cameraEnabled: true,
  facingMode: 'user',
  timer: null,
  seconds: 0
};

let novaCallChannel = null;

const novaCallEl = id => document.getElementById(id);

function novaCallShow(id) {
  ['novaIncomingCall', 'novaActiveCall', 'novaOutgoingCall'].forEach(screen => {
    const el = novaCallEl(screen);
    if (el) el.hidden = screen !== id;
  });

  const overlay = novaCallEl('novaCallOverlay');
  if (overlay) overlay.hidden = false;
}

function novaCallHide() {
  const overlay = novaCallEl('novaCallOverlay');
  if (overlay) overlay.hidden = true;
}

function novaCallSetName(name) {
  const safeName = name || 'Пользователь';

  [
    'novaIncomingName',
    'novaActiveName',
    'novaOutgoingName'
  ].forEach(id => {
    const el = novaCallEl(id);
    if (el) el.textContent = safeName;
  });

  ['novaIncomingAvatar', 'novaOutgoingAvatar', 'novaAudioAvatar'].forEach(id => {
    const el = novaCallEl(id);
    if (el) el.textContent = safeName.charAt(0).toUpperCase();
  });
}

async function novaCallSend(type, payload = {}) {
  if (!novaCall.peerId || !currentUser) return;

  const { error } = await supabaseClient
    .from('call_signals')
    .insert({
      caller_id: currentUser.id,
      receiver_id: novaCall.peerId,
      signal_type: type,
      call_type: novaCall.type,
      payload: {
        call_id: novaCall.id,
        ...payload
      }
    });

  if (error) {
    console.error('NOVA call signal error:', error);
    throw error;
  }
}

async function novaCallGetName(userId) {
  try {
    const { data } = await supabaseClient
      .from('profiles')
      .select('display_name, username')
      .eq('id', userId)
      .maybeSingle();

    return data?.display_name || data?.username || 'Пользователь';
  } catch (error) {
    return 'Пользователь';
  }
}

function novaCallCreatePeer() {
  const pc = new RTCPeerConnection({
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ]
  });

  novaCall.pc = pc;

  pc.onicecandidate = async event => {
    if (!event.candidate || !novaCall.peerId) return;

    try {
      await novaCallSend('ice-candidate', {
        candidate: event.candidate.toJSON()
      });
    } catch (error) {
      console.error('ICE send error:', error);
    }
  };

  pc.ontrack = event => {
    const stream = event.streams[0];
    if (!stream) return;

    novaCall.remoteStream = stream;

    const remoteVideo = novaCallEl('novaRemoteVideo');
    if (remoteVideo) {
      remoteVideo.srcObject = stream;
      remoteVideo.play().catch(() => {});
    }

    const avatar = novaCallEl('novaAudioAvatar');
    if (avatar) {
      avatar.hidden = novaCall.type === 'video';
    }
  };

  pc.onconnectionstatechange = () => {
    const status = novaCallEl('novaCallStatus');
    if (!status) return;

    if (pc.connectionState === 'connected') {
      status.textContent = 'На связи';
      novaCallStartTimer();
    }

    if (pc.connectionState === 'failed') {
      status.textContent = 'Не удалось установить соединение';
    }

    if (pc.connectionState === 'disconnected') {
      status.textContent = 'Соединение прервано...';
    }
  };

  return pc;
}

async function novaCallGetMedia(type) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Браузер не поддерживает доступ к камере и микрофону.');
  }

  return await navigator.mediaDevices.getUserMedia({
    audio: true,
    video: type === 'video'
      ? { facingMode: 'user' }
      : false
  });
}

async function novaStartCall(type) {
  if (!currentUser || !currentChat?.id) {
    alert('Сначала открой личный чат.');
    return;
  }

  if (novaCall.status !== 'idle') {
    alert('Звонок уже активен.');
    return;
  }

  novaCall.id = crypto.randomUUID();
  novaCall.peerId = currentChat.id;
  novaCall.peerName = currentChat.display_name || currentChat.username || 'Пользователь';
  novaCall.type = type;
  novaCall.status = 'outgoing';

  novaCallSetName(novaCall.peerName);
  novaCallShow('novaOutgoingCall');

  const outgoingStatus = novaCallEl('novaOutgoingStatus');
  if (outgoingStatus) outgoingStatus.textContent = 'Подключение...';

  try {
    novaCall.localStream = await novaCallGetMedia(type);

    const localVideo = novaCallEl('novaLocalVideo');
    if (localVideo) {
      localVideo.srcObject = novaCall.localStream;
      localVideo.hidden = type !== 'video';
    }

    const remoteVideo = novaCallEl('novaRemoteVideo');
    if (remoteVideo) remoteVideo.hidden = type !== 'video';

    novaCallCreatePeer();

    novaCall.localStream.getTracks().forEach(track => {
      novaCall.pc.addTrack(track, novaCall.localStream);
    });

    const offer = await novaCall.pc.createOffer();
    await novaCall.pc.setLocalDescription(offer);

    await novaCallSend('offer', {
      sdp: offer.sdp
    });

    novaCall.timeout = setTimeout(() => {
      if (novaCall.status === 'outgoing') {
        novaFinishCall(true);
      }
    }, 45000);

  } catch (error) {
    console.error(error);
    alert('Не удалось начать звонок: ' + error.message);
    await novaFinishCall(false);
  }
}

async function novaAcceptCall() {
  if (novaCall.status !== 'incoming') return;

  try {
    novaCall.status = 'active';

    novaCall.localStream = await novaCallGetMedia(novaCall.type);

    const localVideo = novaCallEl('novaLocalVideo');
    if (localVideo) {
      localVideo.srcObject = novaCall.localStream;
      localVideo.hidden = novaCall.type !== 'video';
    }

    const remoteVideo = novaCallEl('novaRemoteVideo');
    if (remoteVideo) remoteVideo.hidden = novaCall.type !== 'video';

    novaCallCreatePeer();

    novaCall.localStream.getTracks().forEach(track => {
      novaCall.pc.addTrack(track, novaCall.localStream);
    });

    await novaCall.pc.setRemoteDescription({
      type: 'offer',
      sdp: novaCall.offerSdp
    });

    const answer = await novaCall.pc.createAnswer();
    await novaCall.pc.setLocalDescription(answer);

    await novaCallSend('answer', {
      sdp: answer.sdp
    });

    novaCallShow('novaActiveCall');

    const status = novaCallEl('novaCallStatus');
    if (status) status.textContent = 'Соединение...';

  } catch (error) {
    console.error(error);
    alert('Не удалось принять звонок: ' + error.message);
    await novaFinishCall(true);
  }
}

async function novaHandleCallSignal(signal) {
  if (!signal || !currentUser) return;

  const payload = signal.payload || {};

  if (signal.signal_type === 'offer') {
    if (novaCall.status !== 'idle') {
      try {
        await supabaseClient.from('call_signals').insert({
          caller_id: currentUser.id,
          receiver_id: signal.caller_id,
          signal_type: 'reject',
          call_type: signal.call_type,
          payload: { call_id: payload.call_id }
        });
      } catch (error) {
        console.error(error);
      }
      return;
    }

    novaCall.id = payload.call_id;
    novaCall.peerId = signal.caller_id;
    novaCall.peerName = await novaCallGetName(signal.caller_id);
    novaCall.type = signal.call_type;
    novaCall.offerSdp = payload.sdp;
    novaCall.status = 'incoming';

    novaCallSetName(novaCall.peerName);

    const incomingType = novaCallEl('novaIncomingType');
    if (incomingType) {
      incomingType.textContent = signal.call_type === 'video'
        ? 'Входящий видеозвонок'
        : 'Входящий аудиозвонок';
    }

    novaCallShow('novaIncomingCall');
    return;
  }

  if (payload.call_id !== novaCall.id) return;

  if (signal.signal_type === 'answer') {
    if (novaCall.pc && novaCall.pc.signalingState === 'have-local-offer') {
      await novaCall.pc.setRemoteDescription({
        type: 'answer',
        sdp: payload.sdp
      });

      clearTimeout(novaCall.timeout);
      novaCall.status = 'active';
      novaCallShow('novaActiveCall');
    }
    return;
  }

  if (signal.signal_type === 'ice-candidate') {
    if (novaCall.pc && payload.candidate) {
      try {
        await novaCall.pc.addIceCandidate(payload.candidate);
      } catch (error) {
        console.error('ICE candidate error:', error);
      }
    }
    return;
  }

  if (signal.signal_type === 'reject' || signal.signal_type === 'end') {
    await novaFinishCall(false);
  }
}

function novaSetupCallRealtime() {
  if (!currentUser || !supabaseClient) return;

  if (novaCallChannel) {
    supabaseClient.removeChannel(novaCallChannel);
    novaCallChannel = null;
  }

  novaCallChannel = supabaseClient
    .channel('nova-calls-' + currentUser.id)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'call_signals',
        filter: 'receiver_id=eq.' + currentUser.id
      },
      event => {
        novaHandleCallSignal(event.new).catch(console.error);
      }
    )
    .subscribe();
}

function novaCallStartTimer() {
  if (novaCall.timer) return;

  novaCall.seconds = 0;

  novaCall.timer = setInterval(() => {
    novaCall.seconds++;

    const minutes = String(Math.floor(novaCall.seconds / 60)).padStart(2, '0');
    const seconds = String(novaCall.seconds % 60).padStart(2, '0');

    const timer = novaCallEl('novaCallTimer');
    if (timer) timer.textContent = `${minutes}:${seconds}`;
  }, 1000);
}

async function novaFinishCall(sendSignal = true) {
  if (sendSignal && novaCall.peerId && novaCall.id) {
    try {
      await novaCallSend('end');
    } catch (error) {
      console.error(error);
    }
  }

  clearTimeout(novaCall.timeout);
  clearInterval(novaCall.timer);

  if (novaCall.localStream) {
    novaCall.localStream.getTracks().forEach(track => track.stop());
  }

  if (novaCall.pc) {
    novaCall.pc.ontrack = null;
    novaCall.pc.onicecandidate = null;
    novaCall.pc.close();
  }

  ['novaLocalVideo', 'novaRemoteVideo'].forEach(id => {
    const video = novaCallEl(id);
    if (video) {
      video.srcObject = null;
      video.hidden = true;
    }
  });

  novaCall = {
    id: null,
    peerId: null,
    peerName: 'Пользователь',
    type: 'audio',
    status: 'idle',
    pc: null,
    localStream: null,
    remoteStream: null,
    muted: false,
    cameraEnabled: true,
    facingMode: 'user',
    timer: null,
    seconds: 0
  };

  novaCallHide();
}

async function novaRejectCall() {
  if (novaCall.peerId && novaCall.id) {
    try {
      await novaCallSend('reject');
    } catch (error) {
      console.error(error);
    }
  }

  await novaFinishCall(false);
}

function novaToggleMute() {
  if (!novaCall.localStream) return;

  novaCall.muted = !novaCall.muted;

  novaCall.localStream.getAudioTracks().forEach(track => {
    track.enabled = !novaCall.muted;
  });

  const button = novaCallEl('novaMuteButton');
  if (button) {
    button.querySelector('span').textContent =
      novaCall.muted ? 'Включить микрофон' : 'Микрофон';
  }
}

function novaToggleCamera() {
  if (!novaCall.localStream) return;

  const track = novaCall.localStream.getVideoTracks()[0];
  if (!track) return;

  novaCall.cameraEnabled = !novaCall.cameraEnabled;
  track.enabled = novaCall.cameraEnabled;

  const button = novaCallEl('novaCameraButton');
  if (button) {
    button.querySelector('span').textContent =
      novaCall.cameraEnabled ? 'Камера' : 'Включить камеру';
  }
}

async function novaSwitchCamera() {
  if (!novaCall.localStream || novaCall.type !== 'video') return;

  const oldTrack = novaCall.localStream.getVideoTracks()[0];
  if (!oldTrack) return;

  const nextFacing = novaCall.facingMode === 'user'
    ? 'environment'
    : 'user';

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: nextFacing } },
      audio: false
    });

    const newTrack = stream.getVideoTracks()[0];
    const sender = novaCall.pc?.getSenders().find(s => s.track?.kind === 'video');

    if (sender) await sender.replaceTrack(newTrack);

    novaCall.localStream.removeTrack(oldTrack);
    oldTrack.stop();

    novaCall.localStream.addTrack(newTrack);
    novaCall.facingMode = nextFacing;

    const localVideo = novaCallEl('novaLocalVideo');
    if (localVideo) localVideo.srcObject = novaCall.localStream;

  } catch (error) {
    console.error(error);
    alert('Не удалось переключить камеру.');
  }
}

/* Кнопки интерфейса */

document.addEventListener('DOMContentLoaded', () => {
  novaCallEl('novaAudioCallButton')?.addEventListener('click', () => {
    novaStartCall('audio');
  });

  novaCallEl('novaVideoCallButton')?.addEventListener('click', () => {
    novaStartCall('video');
  });

  novaCallEl('novaAcceptCall')?.addEventListener('click', novaAcceptCall);
  novaCallEl('novaRejectCall')?.addEventListener('click', novaRejectCall);

  novaCallEl('novaEndCall')?.addEventListener('click', () => {
    novaFinishCall(true);
  });

  novaCallEl('novaCancelCall')?.addEventListener('click', () => {
    novaFinishCall(true);
  });

  novaCallEl('novaCallClose')?.addEventListener('click', () => {
    if (novaCall.status === 'incoming') {
      novaRejectCall();
    } else {
      novaFinishCall(true);
    }
  });

  novaCallEl('novaMuteButton')?.addEventListener('click', novaToggleMute);
  novaCallEl('novaCameraButton')?.addEventListener('click', novaToggleCamera);
  novaCallEl('novaSwitchCamera')?.addEventListener('click', novaSwitchCamera);
});

/* Запускаем прослушивание звонков после авторизации */

const novaOriginalLoadProfile = loadProfile;

loadProfile = async function (...args) {
  const result = await novaOriginalLoadProfile.apply(this, args);
  novaSetupCallRealtime();
  return result;
};

/* =====================================
   NOVA — GIFT STORE MODULE
===================================== */

let novaGiftCatalog = [];
let novaGiftInventory = [];
let novaGiftFilter = 'all';

const NOVA_GIFT_BUCKET = 'gift-images';

// Определяем коллекцию подарка
function novaGetGiftCollection(gift) {
  const id = String(gift.id || '').toLowerCase();
  const raw = Array.isArray(gift.collections)
    ? gift.collections.join(' ')
    : String(gift.collections || '');

  const value = (id + ' ' + raw).toLowerCase();

  if (
    id.includes('santa') ||
    id.includes('christmas') ||
    value.includes('christmas') ||
    value.includes('new_year') ||
    value.includes('новогод')
  ) return 'christmas';

  if (
    id.includes('cat') ||
    value.includes('cat') ||
    value.includes('кош')
  ) return 'cats';

  if (
    id.includes('ferrari') ||
    id.includes('car') ||
    value.includes('car') ||
    value.includes('маш')
  ) return 'cars';

  if (
    id.includes('deer') ||
    value.includes('deer') ||
    value.includes('олень')
  ) return 'deer';

  return 'all';
}

// Получаем публичную ссылку изображения
function novaGiftImageUrl(path) {
  if (!path || !supabaseClient) return '';

  const { data } = supabaseClient.storage
    .from(NOVA_GIFT_BUCKET)
    .getPublicUrl(path);

  return data?.publicUrl || '';
}

// Загружаем магазин
async function loadGiftStore() {
  const grid = document.getElementById('giftStoreGrid');
  const inventory = document.getElementById('myGiftInventory');

  if (!grid || !inventory) return;

  if (!currentUser || !supabaseClient) {
    grid.innerHTML =
      '<p class="nova-gift-empty">Войди в NOVA, чтобы покупать подарки.</p>';

    inventory.innerHTML =
      '<p class="nova-gift-empty">Войди, чтобы увидеть свои подарки.</p>';

    return;
  }

  grid.innerHTML =
    '<p class="nova-gift-loading">Загружаем магазин...</p>';

  try {
    const { data, error } = await supabaseClient
      .from('gift_catalog')
      .select('*')
      .eq('active', true)
      .order('sort_order', { ascending: true });

    if (error) throw error;

    novaGiftCatalog = data || [];

    renderNovaGiftStore();
    await loadNovaGiftInventory();

  } catch (error) {
    console.error('NOVA gift catalog error:', error);

    grid.innerHTML =
      '<p class="nova-gift-empty">Не удалось загрузить магазин.</p>';

    notify('Ошибка загрузки подарков');
  }
}

// Отображаем карточки
function renderNovaGiftStore() {
  const grid = document.getElementById('giftStoreGrid');
  if (!grid) return;

  grid.innerHTML = '';

  const gifts = novaGiftCatalog.filter(gift => {
    return novaGiftFilter === 'all' ||
      novaGetGiftCollection(gift) === novaGiftFilter;
  });

  if (!gifts.length) {
    grid.innerHTML =
      '<p class="nova-gift-empty">В этой коллекции пока нет подарков.</p>';
    return;
  }

  gifts.forEach(gift => {
    const card = document.createElement('article');
    card.className = 'nova-gift-card';

    const imageWrap = document.createElement('div');
    imageWrap.className = 'nova-gift-image-wrap';

    const image = document.createElement('img');
    image.className = 'nova-gift-image';
    image.alt = gift.title || 'Подарок';
    image.loading = 'lazy';

    const imageUrl = novaGiftImageUrl(gift.image_path);

    if (imageUrl) {
      image.src = imageUrl;
      image.onerror = () => {
        imageWrap.innerHTML =
          '<span class="nova-gift-image-placeholder">Изображение недоступно</span>';
      };
      imageWrap.appendChild(image);
    } else {
      imageWrap.innerHTML =
        '<span class="nova-gift-image-placeholder">Нет изображения</span>';
    }

    const info = document.createElement('div');
    info.className = 'nova-gift-info';

    const title = document.createElement('h4');
    title.textContent = gift.title || 'Подарок';

    const price = document.createElement('div');
    price.className = 'nova-gift-price';
    price.textContent =
      Number(gift.price).toLocaleString('ru-RU') + ' NOV';

    const buyButton = document.createElement('button');
    buyButton.className = 'nova-gift-buy';
    buyButton.type = 'button';
    buyButton.textContent = 'Купить подарок';

    buyButton.addEventListener('click', () => {
      buyNovaGift(gift.id, buyButton);
    });

    info.append(title, price, buyButton);
    card.append(imageWrap, info);
    grid.appendChild(card);
  });
}

// Фильтрация коллекций
function filterGiftCollection(collection, button) {
  novaGiftFilter = collection;

  document.querySelectorAll('[data-gift-filter]').forEach(item => {
    item.classList.toggle(
      'active',
      item.dataset.giftFilter === collection
    );
  });

  renderNovaGiftStore();
}

// Обновляем баланс из базы
async function refreshNovaBalance() {
  if (!currentUser || !supabaseClient) return;

  const { data, error } = await supabaseClient
    .from('profiles')
    .select('balance')
    .eq('id', currentUser.id)
    .maybeSingle();

  if (error) {
    console.error('NOVA balance refresh error:', error);
    return;
  }

  if (data) {
    balance = Number(data.balance) || 0;
    updateBalance();
  }
}

// Покупка подарка
async function buyNovaGift(giftId, button) {
  if (!currentUser || !supabaseClient) {
    notify('Сначала войди в аккаунт');
    return;
  }

  if (button) {
    button.disabled = true;
    button.textContent = 'Покупаем...';
  }

  try {
    const { data, error } = await supabaseClient.rpc(
      'buy_nova_gift',
      { p_gift_id: giftId }
    );

    if (error) throw error;

    await refreshNovaBalance();
    await loadNovaGiftInventory();

    notify('Подарок куплен!');

    console.log('NOVA gift purchased:', data);

  } catch (error) {
    console.error('NOVA gift purchase error:', error);

    const message = String(error.message || '').toLowerCase();

    if (
      message.includes('insufficient') ||
      message.includes('balance') ||
      message.includes('недостат')
    ) {
      notify('Недостаточно NOV для покупки');
    } else {
      notify(error.message || 'Не удалось купить подарок');
    }

  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = 'Купить подарок';
    }
  }
}

// Загружаем инвентарь
async function loadNovaGiftInventory() {
  const box = document.getElementById('myGiftInventory');
  const count = document.getElementById('myGiftCount');

  if (!box || !currentUser || !supabaseClient) return;

  const { data, error } = await supabaseClient
    .from('user_gifts')
    .select('*')
    .eq('owner_id', currentUser.id)
    .order('acquired_at', { ascending: false });

  if (error) {
    console.error('NOVA inventory error:', error);
    box.innerHTML =
      '<p class="nova-gift-empty">Не удалось загрузить инвентарь.</p>';
    return;
  }

  novaGiftInventory = data || [];

  if (count) {
    count.textContent = novaGiftInventory.length + ' шт.';
  }

  renderNovaGiftInventory();
}

// Отображаем инвентарь
function renderNovaGiftInventory() {
  const box = document.getElementById('myGiftInventory');
  if (!box) return;

  box.innerHTML = '';

  if (!novaGiftInventory.length) {
    box.innerHTML =
      '<p class="nova-gift-empty">У тебя пока нет подарков. Самое время выбрать первый!</p>';
    return;
  }

  novaGiftInventory.forEach(owned => {
    const gift = novaGiftCatalog.find(
      item => item.id === owned.gift_id
    );

    if (!gift) return;

    const row = document.createElement('div');
    row.className = 'nova-owned-gift';

    const image = document.createElement('img');
    image.src = novaGiftImageUrl(gift.image_path);
    image.alt = gift.title || 'Подарок';

    const info = document.createElement('div');
    info.className = 'nova-owned-info';

    const title = document.createElement('b');
    title.textContent = gift.title || 'Подарок';

    const date = document.createElement('small');
    date.textContent = owned.acquired_at
      ? 'Получен: ' + new Date(owned.acquired_at).toLocaleDateString('ru-RU')
      : 'Твой подарок';

    const sendForm = document.createElement('div');
    sendForm.className = 'nova-gift-send';

    const username = document.createElement('input');
    username.type = 'text';
    username.placeholder = '@username';
    username.maxLength = 21;
    username.autocomplete = 'off';

    const sendButton = document.createElement('button');
    sendButton.type = 'button';
    sendButton.textContent = 'Подарить';

    sendButton.addEventListener('click', () => {
      sendNovaGift(owned.id, username.value, sendButton);
    });

    sendForm.append(username, sendButton);
    info.append(title, date, sendForm);
    row.append(image, info);
    box.appendChild(row);
  });
}

// Передача подарка по username
async function sendNovaGift(userGiftId, usernameValue, button) {
  if (!currentUser || !supabaseClient) {
    notify('Сначала войди в аккаунт');
    return;
  }

  const username = String(usernameValue || '')
    .trim()
    .replace(/^@/, '')
    .toLowerCase();

  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    notify('Проверь username получателя');
    return;
  }

  if (button) {
    button.disabled = true;
    button.textContent = 'Поиск...';
  }

  try {
    const { data: users, error: searchError } =
      await supabaseClient.rpc('search_profiles', {
        search_term: username
      });

    if (searchError) throw searchError;

    const receiver = (users || []).find(user =>
      String(user.username || '').toLowerCase() === username
    );

    if (!receiver) {
      throw new Error('Пользователь с таким username не найден');
    }

    const receiverId = receiver.id || receiver.user_id;

    if (!receiverId) {
      throw new Error('Не удалось определить аккаунт получателя');
    }

    if (receiverId === currentUser.id) {
      throw new Error('Нельзя подарить подарок самому себе');
    }

    if (button) button.textContent = 'Отправляем...';

    const { error } = await supabaseClient.rpc(
      'send_nova_gift',
      {
        p_user_gift_id: userGiftId,
        p_receiver_id: receiverId
      }
    );

    if (error) throw error;

    await loadNovaGiftInventory();

    notify('Подарок успешно отправлен!');

  } catch (error) {
    console.error('NOVA gift transfer error:', error);
    notify(error.message || 'Не удалось отправить подарок');

  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = 'Подарить';
    }
  }
}

// Подключаем загрузку магазина к открытию страницы
const novaOriginalShowPage = showPage;

showPage = function(page) {
  novaOriginalShowPage(page);

  if (page === 'gifts') {
    loadGiftStore();
  }
};

console.log('NOVA Gift Store module loaded');
