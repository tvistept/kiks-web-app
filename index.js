const TelegramBot = require('node-telegram-bot-api');
const { google } = require('googleapis');
const apiRouter = require('./api');
const { tg_token, google_worksheet_id, google_sheet_id, google_worksheet_id_kiks2, tg_token_kiks2, tg_test_token, webhook_token } = require('/app-configs/tokens.js');
const USER1_SHEET_ID = google_sheet_id;
const USER2_SHEET_ID = google_worksheet_id_kiks2;
const USER3_SHEET_ID = '1_JC03Ev-OvUXufVjCPyJbRMiMnc53CAsJS4Ko84njiU';
const USER4_SHEET_ID = '1Hux_RVoxUE5OFTISRiNVwEiM-4MmMOow2eDfJR5A8yk';
const SERVICE_SHEET_ID = google_worksheet_id;
const WEB_APP_URL = 'https://tvistept.github.io/kiks-test-react-app/';
const KEY_FILE = '/app-configs/google.json';

const bot = new TelegramBot(tg_token_kiks2, { polling: false });

const sequelize = require('./db');
const { Op } = require('sequelize');
const models = require('./models');
const { User, Booking } = models;
const messages = require('./messages');
const { greating_message, rules_message, about_message } = messages;

const today = new Date();
today.setHours(0, 0, 0, 0);

const https = require('https');
const fs = require('fs');
const sslOptions = {
    key: fs.readFileSync('/etc/letsencrypt/live/kiks.space/privkey.pem'),
    cert: fs.readFileSync('/etc/letsencrypt/live/kiks.space/fullchain.pem')
};

const express = require('express');
const cors = require('cors');
const app = express();

app.use(cors({
    origin: ['https://kiks-app.ru', 'https://kiks.space', 'https://tvistept.github.io/kiks-test-react-app/', 'https://tvistept.github.io/kiks-admin-panel/', 'https://tvistept.github.io'],
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE']
}));

const http = require('http');

app.use(express.json());

// Ручная обработка webhook (работает со старыми версиями библиотеки)
app.post('/webhook', (req, res) => {
    try {
        // Проверяем secret_token для безопасности
        if (webhook_token && req.headers['x-telegram-bot-api-secret-token'] !== webhook_token) {
            console.warn('Invalid secret token');
            return res.status(403).send('Forbidden');
        }
        
        // Передаём обновление боту
        bot.processUpdate(req.body);
        
        // Отвечаем Telegram, что всё ок
        res.sendStatus(200);
    } catch (error) {
        console.error('Webhook error:', error);
        res.sendStatus(500);
    }
});

http.createServer((req, res) => {
    res.writeHead(301, { "Location": "https://" + req.headers['host'] + req.url });
    res.end();
}).listen(80);

app.use('/api', apiRouter);

const API_PORT = 8443;

https.createServer(sslOptions, app).listen(API_PORT, '0.0.0.0', async () => {
    console.log(`HTTPS сервер запущен на https://kiks.space:${API_PORT}`);

    // Устанавливаем webhook
    const webhookUrl = `https://kiks.space:${API_PORT}/webhook`;
    try {
        const result = await bot.setWebHook(webhookUrl, {
            secret_token: webhook_token,
            allowed_updates: ['message', 'callback_query']
        });
        console.log('Webhook установлен:', result ? 'успешно' : 'не удалось');
        
        // Проверяем статус webhook
        const webhookInfo = await bot.getWebHookInfo();
        console.log('Информация о webhook:', webhookInfo);
    } catch (err) {
        console.error('Ошибка установки webhook:', err);
    }
});

async function testConnection() {
    try {
        await sequelize.authenticate();
        await sequelize.sync();
        console.log('Connection has been established successfully.');
    } catch (error) {
        console.error('Unable to connect to the database:', error);
    }
}
testConnection();

//единый клиент для всех запросов
const auth = new google.auth.GoogleAuth({
  keyFile: KEY_FILE,
  scopes: ['https://www.googleapis.com/auth/spreadsheets'],
});

// Инициализация клиента при старте приложения
let sheetsClient;
(async function init() {
  sheetsClient = google.sheets({ 
    version: 'v4', 
    auth: await auth.getClient() 
  });
})();

const editMessage = async(chatId, messageId, text, replyMarkup = null) => {
  bot.editMessageText(text, {chat_id: chatId, message_id: messageId, reply_markup: replyMarkup, parse_mode: 'HTML', disable_web_page_preview: true, link_preview_options: {is_disabled: true},} )
}

const dateFormat = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric'
});

function dateFromString(dateString) {
  const [day, month, year] = dateString.split('.').map(Number);
  const date = new Date(year, month - 1, day);
  return date;
}

let getBookingTime = (time, offsetHours) => {
  const [h] = time.split(":").map(Number);
  const date = new Date();
  date.setHours(h + offsetHours, 0, 0);
  return String(date.getHours()).padStart(2, "0") + ":00:00";
}

let getSheetId = (clubId) => {
  switch (clubId) {
    case 'kiks1':
      return USER1_SHEET_ID;
      break;
    case 'kiks2':
      return USER2_SHEET_ID;
      break;
    case 'kiks3':
      return USER3_SHEET_ID;
      break;
    case 'kiks4':
      return USER4_SHEET_ID;
      break
  }
}

function isHoliday(date) {
  const holidays = [
    '02.01.2026',
    '03.01.2026',
    '04.01.2026',
    '05.01.2026',
    '06.01.2026',
    '07.01.2026',
    '08.01.2026',
    '09.01.2026',
    '10.01.2026',
    '09.03.2026',
    '01.05.2026',
    '11.05.2026',
    '12.06.2026',
    '02.01.2027',
    '03.01.2027',
    '04.01.2027',
    '05.01.2027',
    '06.01.2027',
    '07.01.2027',
    '08.01.2027',
    '09.01.2027',
    '10.01.2027',
  ];

  const dateString = `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}.${date.getFullYear()}`;
  return holidays.includes(dateString);
}

function isWeekend(date, clubId) {
  const weekendDays = [
    '02.01.2026',
    '03.01.2026',
    '04.01.2026',
    '05.01.2026',
    '06.01.2026',
    '07.01.2026',
    '08.01.2026',
    '09.01.2026',
    '10.01.2026',
    '09.03.2026',
    '01.05.2026',
    '11.05.2026',
    '12.06.2026',
    '02.01.2027',
    '03.01.2027',
    '04.01.2027',
    '05.01.2027',
    '06.01.2027',
    '07.01.2027',
    '08.01.2027',
    '09.01.2027',
    '10.01.2027',
  ];

  const day = date.getDay();

  if (clubId == 'kiks3') {
    if (day === 0 || day === 6) {
      return true;
    }
  } else {
    if (day === 0 || day === 6) {
      return true;
    }
  }

  const dateString = `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}.${date.getFullYear()}`;
  return weekendDays.includes(dateString);
}

function isFriday(date) {
  const day = date.getDay();
  return day === 5
}

function isSunday(date) {
  const day = date.getDay();
  return day === 0
}

function generateBookingId(chatId, bookDate, bookTime, tableNum) {
  bookDate = bookDate.replaceAll('.','')
  bookTime = bookTime.replaceAll(':','')
  return `${chatId}${bookDate}${bookTime}${tableNum}`
}

function getRangeObject(input) {
  const [sheetName, cellsPart] = input.split('!');
  const [firstCell, secondCell] = cellsPart.split(':');

  // Извлекаем буквы и цифры из ячеек
  const letter1 = firstCell.match(/[A-Za-z]+/)[0];
  const letter2 = secondCell.match(/[A-Za-z]+/)[0];
  const row = firstCell.match(/\d+/)[0]; // предполагаем, что номер строки одинаков в обоих ячейках

  // Функция для преобразования буквы в индекс (A=0, B=1, ..., Z=25, AA=26, AB=27 и т.д.)
  function letterToIndex(letter) {
      let index = 0;
      letter = letter.toUpperCase();
      for (let i = 0; i < letter.length; i++) {
          index = index * 26 + (letter.charCodeAt(i) - 'A'.charCodeAt(0) + 1);
      }
      return index - 1; // чтобы A было 0, а не 1
  }

  const cellIndex1 = letterToIndex(letter1);
  const cellIndex2 = letterToIndex(letter2);

  const result = {
      sheetName,
      firstCell,
      secondCell,
      cellIndex1,
      cellIndex2,
      row: parseInt(row)
  };
  return result
}

async function appendRow(spreadsheetId, range, values) {
  const resource = { values };
  const response = await sheetsClient.spreadsheets.values.append({
    spreadsheetId,
    range,
    valueInputOption: 'RAW', // Можно использовать RAW или USER_ENTERED
    resource,
  });

  console.log(`${response.data.updates.updatedCells} ячеек добавлено.`);
}

async function writeToCell(spreadsheetId, range, value) {
  const values = [ [value] ];
  const resource = { values };
  const response = await sheetsClient.spreadsheets.values.update({
    spreadsheetId,
    range,
    valueInputOption: 'USER_ENTERED', // или 'RAW'
    resource,
  });

  console.log(`${response.data.updatedCells} ячеек обновлено.`);
}

async function mergeCells(sheets, range, spreadsheetId) {
  const { sheetName, cellIndex1, cellIndex2, row } = getRangeObject(range);

  // Получаем sheetId по имени листа
  const sheetRes = await sheets.spreadsheets.get({ spreadsheetId });
  const sheet = sheetRes.data.sheets.find(s => s.properties.title === sheetName);
  const sheetIdToMerge = sheet.properties.sheetId;

  // Формируем запрос на объединение A2:B2 (строка 2 = индекс 1, столбцы A=0, B=1)
  const request = {
    spreadsheetId,
    resource: {
      requests: [
        {
          mergeCells: {
            range: {
              sheetId:sheetIdToMerge,
              startRowIndex: row-1,    // строка 2 (индексация с 0)
              endRowIndex: row,      // до строки 3 (не включая)
              startColumnIndex: cellIndex1, // столбец A (индексация с 0)
              endColumnIndex: cellIndex2+1    // до столбца C (не включая)
            },
            mergeType: 'MERGE_ALL'
          }
        }
      ]
    }
  };

  // Выполняем запрос
  await sheets.spreadsheets.batchUpdate(request);
  console.log(`Ячейки успешно объединены на листе ${sheetName}.`);
}

async function writeToRange(spreadsheetId, range, value, unmerge = false) {
  try {
    const values = [value];

    if (unmerge) {
      const response = await sheetsClient.spreadsheets.values.update({
        spreadsheetId,
        range,
        valueInputOption: 'USER_ENTERED',
        resource: { values },
      });
      console.log(`${response.data.updatedCells} ячеек обновлено.`);

      await unmergeCells(sheetsClient, range, spreadsheetId);
    } else {
      await mergeCells(sheetsClient, range, spreadsheetId);

      const response = await sheetsClient.spreadsheets.values.update({
        spreadsheetId,
        range,
        valueInputOption: 'USER_ENTERED',
        resource: { values },
      });
      console.log(`${response.data.updatedCells} ячеек обновлено.`);
    }
    
    return true;
  } catch (error) {
    console.error('Ошибка в writeToRange:', error);
    throw error;
  }
}

async function getSheetLink(sheetName, spreadsheetId) {
//   const spreadsheetId = USER_SHEET_ID;
  // Получаем список листов и их свойства
  const res = await sheetsClient.spreadsheets.get({ spreadsheetId });
  const sheet = res.data.sheets.find(s => s.properties.title === sheetName);

  if (!sheet) {
    throw new Error(`Лист "${sheetName}" не найден.`);
  }

  const gid = sheet.properties.sheetId;
  const link = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit#gid=${gid}`;
  return link;
}

async function unmergeCells(sheets, range, spreadsheetId) {
  const { sheetName, cellIndex1, cellIndex2, row } = getRangeObject(range);

  // Получаем sheetId по имени листа
  const sheetRes = await sheets.spreadsheets.get({ spreadsheetId });
  const sheet = sheetRes.data.sheets.find(s => s.properties.title === sheetName);
  const sheetIdToUnmerge = sheet.properties.sheetId;
  // Формируем запрос на объединение A2:B2 (строка 2 = индекс 1, столбцы A=0, B=1)
  const request = {
    spreadsheetId,
    resource: {
      requests: [
        {
          unmergeCells: {
            range: {
              sheetId:sheetIdToUnmerge,
              startRowIndex: row-1,    // строка 2 (индексация с 0)
              endRowIndex: row,      // до строки 3 (не включая)
              startColumnIndex: cellIndex1, // столбец A (индексация с 0)
              endColumnIndex: cellIndex2+1    // до столбца C (не включая)
            },
          }
        }
      ]
    }
  };

  // Выполняем запрос
  await sheets.spreadsheets.batchUpdate(request);
  console.log(`Ячейки успешно разъединены на листе ${sheetName}.`);
}

async function bookTable(bookDate, bookTime, tableNum, hours, userName, club) { 
  try {
    let timeToColumn = isWeekend(dateFromString(bookDate), club)
      ? { '12:00': 'C', '13:00': 'D', '14:00': 'E', '15:00': 'F', '16:00': 'G', '17:00': 'H', '18:00': 'I', '19:00': 'J', '20:00': 'K', '21:00': 'L', '22:00': 'M', '23:00': 'N', '00:00': 'O', '01:00': 'P' }
      : { '14:00': 'C', '15:00': 'D', '16:00': 'E', '17:00': 'F', '18:00': 'G', '19:00': 'H', '20:00': 'I', '21:00': 'J', '22:00': 'K', '23:00': 'L', '00:00': 'M', '01:00': 'N' };

    if (club === 'kiks4') {
      timeToColumn = { '18:00': 'C', '19:00': 'D', '20:00': 'E', '21:00': 'F', '22:00': 'G', '23:00': 'H', '00:00': 'I', '01:00': 'J', '02:00': 'K', '03:00': 'L', '04:00': 'M', '05:00': 'N'}
    }

    if (club === 'kiks3' ) {
      isWeekend(dateFromString(bookDate), club) ? 
      timeToColumn = { '13:00': 'C', '14:00': 'D', '15:00': 'E', '16:00': 'F', '17:00': 'G', '18:00': 'H', '19:00': 'I', '20:00': 'J', '21:00': 'K', '22:00': 'L', '23:00': 'M', '00:00': 'N', '01:00': 'P',  } :
      timeToColumn = { '14:00': 'C', '15:00': 'D', '16:00': 'E', '17:00': 'F', '18:00': 'G', '19:00': 'H', '20:00': 'I', '21:00': 'J', '22:00': 'K', '23:00': 'L',};

      if (isFriday(dateFromString(bookDate))) {
        timeToColumn = { '13:00': 'C', '14:00': 'D', '15:00': 'E', '16:00': 'F', '17:00': 'G', '18:00': 'H', '19:00': 'I', '20:00': 'J', '21:00': 'K', '22:00': 'L', '23:00': 'M', '00:00': 'N', '01:00': 'P',  }
      }

      if (isSunday(dateFromString(bookDate))) {
        timeToColumn = { '14:00': 'C', '15:00': 'D', '16:00': 'E', '17:00': 'F', '18:00': 'G', '19:00': 'H', '20:00': 'I', '21:00': 'J', '22:00': 'K', '23:00': 'L',}
      }

      if(isHoliday(dateFromString(bookDate))) {
        timeToColumn = { '13:00': 'C', '14:00': 'D', '15:00': 'E', '16:00': 'F', '17:00': 'G', '18:00': 'H', '19:00': 'I', '20:00': 'J', '21:00': 'K', '22:00': 'L', '23:00': 'M', '00:00': 'N', '01:00': 'P',  }
      }
    }

    let sheet_id = getSheetId(club);
    const startColumn = timeToColumn[bookTime];
    const startRow = parseInt(tableNum) + 1;

    if (parseInt(hours) > 1) {
      const nextColumn = String.fromCharCode(startColumn.charCodeAt(0) + (parseInt(hours) - 1));
      await writeToRange(sheet_id, `${bookDate}!${startColumn}${startRow}:${nextColumn}${startRow}`, [userName, userName]);
    } else {
      await writeToCell(sheet_id, `${bookDate}!${startColumn}${startRow}`, userName);
    }
    return true;

  } catch (error) {
    console.error('Ошибка в bookTable:', error);
    throw error;
  }
}

async function deleteBooking(bookDate, bookTime, tableNum, hours, clubId) { 
    try {
      // Определяем колонку для времени
      let timeToColumn = {}
      isWeekend(dateFromString(bookDate), clubId) ? timeToColumn = {
          '12:00': 'C',
          '13:00': 'D',
          '14:00': 'E',
          '15:00': 'F',
          '16:00': 'G',
          '17:00': 'H',
          '18:00': 'I',
          '19:00': 'J',
          '20:00': 'K',
          '21:00': 'L',
          '22:00': 'M',
          '23:00': 'N',
          '00:00': 'O',
          '01:00': 'P',
      } : timeToColumn = {
          '14:00': 'C',
          '15:00': 'D',
          '16:00': 'E',
          '17:00': 'F',
          '18:00': 'G',
          '19:00': 'H',
          '20:00': 'I',
          '21:00': 'J',
          '22:00': 'K',
          '23:00': 'L',
          '00:00': 'M',
          '01:00': 'N'
      };

      if (clubId === 'kiks4') {
        timeToColumn = { '18:00': 'C', '19:00': 'D', '20:00': 'E', '21:00': 'F', '22:00': 'G', '23:00': 'H', '00:00': 'I', '01:00': 'J', '02:00': 'K', '03:00': 'L', '04:00': 'M', '05:00': 'N'}
      }

      let startDate = new Date('2026-08-24');
      let checkDate = dateFromString(bookDate);
      startDate.setHours(0, 0, 0, 0);
      checkDate.setHours(0, 0, 0, 0);

      if (clubId === 'kiks3' && checkDate >= startDate) {
        isWeekend(dateFromString(bookDate), clubId) ? 
        timeToColumn = { '13:00': 'C', '14:00': 'D', '15:00': 'E', '16:00': 'F', '17:00': 'G', '18:00': 'H', '19:00': 'I', '20:00': 'J', '21:00': 'K', '22:00': 'L', '23:00': 'M', '00:00': 'N', '01:00': 'P',  } :
        timeToColumn = { '14:00': 'C', '15:00': 'D', '16:00': 'E', '17:00': 'F', '18:00': 'G', '19:00': 'H', '20:00': 'I', '21:00': 'J', '22:00': 'K', '23:00': 'L',};

        if (isFriday(dateFromString(bookDate))) {
          timeToColumn = { '13:00': 'C', '14:00': 'D', '15:00': 'E', '16:00': 'F', '17:00': 'G', '18:00': 'H', '19:00': 'I', '20:00': 'J', '21:00': 'K', '22:00': 'L', '23:00': 'M', '00:00': 'N', '01:00': 'P',  }
        }

        if (isSunday(dateFromString(bookDate))) {
          timeToColumn = { '14:00': 'C', '15:00': 'D', '16:00': 'E', '17:00': 'F', '18:00': 'G', '19:00': 'H', '20:00': 'I', '21:00': 'J', '22:00': 'K', '23:00': 'L',};
        }

        if(isHoliday(dateFromString(bookDate))) {
          timeToColumn = { '13:00': 'C', '14:00': 'D', '15:00': 'E', '16:00': 'F', '17:00': 'G', '18:00': 'H', '19:00': 'I', '20:00': 'J', '21:00': 'K', '22:00': 'L', '23:00': 'M', '00:00': 'N', '01:00': 'P',  }
        }
      }

      let spreadsheetId = getSheetId(clubId);
      const startColumn = timeToColumn[bookTime];
      const startRow = parseInt(tableNum) + 1; // Строка = номер стола + 1

      if (parseInt(hours) > 1 ) {
          const nextColumn = String.fromCharCode(startColumn.charCodeAt(0) + (parseInt(hours) - 1));
          await writeToRange(spreadsheetId, `${bookDate}!${startColumn}${startRow}:${nextColumn}${startRow}`, ['', ''], true);
      } else {
        await writeToCell(spreadsheetId, `${bookDate}!${startColumn}${startRow}`, '');
      }
      return true
    } catch (error) {
      console.log(error)
      return false
    }
}

async function deleteUserBookingRow(bookingId) {
  const spreadsheetId = SERVICE_SHEET_ID;
  const sheetName = 'userBooking';
  const valueToDelete = bookingId;

  // Получаем sheetId
  const spreadsheet = await sheetsClient.spreadsheets.get({ spreadsheetId });
  const sheet = spreadsheet.data.sheets.find(s => s.properties.title === sheetName);
  const sheetId = sheet.properties.sheetId;

  // Получаем все строки
  const res = await sheetsClient.spreadsheets.values.get({
    spreadsheetId,
    range: sheetName,
  });
  const rows = res.data.values;

  // Ищем нужную строку (столбец F, индекс 5)
  let rowIndexToDelete = null;
  for (let i = 1; i < rows.length; i++) {
    if (rows[i][5] === valueToDelete) {
      rowIndexToDelete = i;
      break;
    }
  }

  if (rowIndexToDelete !== null) {
    await sheetsClient.spreadsheets.batchUpdate({
      spreadsheetId,
      resource: {
        requests: [
          {
            deleteDimension: {
              range: {
                sheetId: sheetId,
                dimension: 'ROWS',
                startIndex: rowIndexToDelete,
                endIndex: rowIndexToDelete + 1,
              },
            },
          },
        ],
      },
    });
    console.log('Строка удалена');
  } else {
    console.log('Строка не найдена');
  }
}

bot.on('message', async (msg) => {
    const chatId = msg.chat.id;
    const text = msg.text;

    const userToReturn  = await User.findOne({ where: { chat_id: chatId } }); 

    if (userToReturn?.blocked_status == 1) {
        await bot.sendMessage(chatId, 'Упс, что-то пошло не так. Попробуй позже.')
        //Ты заблокирован и не можешь выполнять действия в боте.
        return;
    }

    if (text === '/start') {
        if (!userToReturn?.chat_id) {
            await User.create({ chat_id: chatId, firstName: msg.chat.first_name||msg.chat.username||chatId, user_name: msg.chat.username });
            userName = null
        } else {
            userName = userToReturn.firstName
        }

        let salutMessage = userName ? `Салют, ${userName}!\n\n` : `Салют!\n\n`
        await bot.sendMessage(chatId, `${salutMessage}${greating_message}`, {
            reply_markup: {
                keyboard: [
                    [{ text: 'Прикинуть кий к носу', web_app: { url: `${WEB_APP_URL}?user_id=${chatId}` } }],
                ],
                "resize_keyboard": true,
                "selective": false,
                "one_time_keyboard": false,
                "is_persistent": true,
            }
        });
    }
    if (text === '/rules') {
      console.log('выполняю команду rules')
      try {
        await bot.sendMessage(chatId, rules_message,  {
            reply_markup: {
                keyboard: [
                    [{ text: 'Прикинуть кий к носу', web_app: { url: `${WEB_APP_URL}?user_id=${chatId}` } }],
                ],
                "resize_keyboard": true,
                "selective": false,
                "one_time_keyboard": false,
                "is_persistent": true,
            }
        });
      } catch (error) {
        console.error(error);
      }
    }
    if (text === '/about') {
        await bot.sendMessage(chatId, about_message, {
          parse_mode: 'HTML', 
          no_webpage:true, 
          disable_web_page_preview:true, 
          link_preview_options: {is_disabled: true},
          reply_markup: {
            keyboard: [
                [{ text: 'Прикинуть кий к носу', web_app: { url: `${WEB_APP_URL}?user_id=${chatId}` } }],
            ],
            "resize_keyboard": true,
            "one_time_keyboard": false,
            "selective": false,
            "is_persistent": true,
          }
        });
    }
    if (text === '/my_bookings') {
        const userBookings = await Booking.findAll({
            where: {
              booking_date: {
                [Op.gt]: today,
              },
              chat_id: chatId,
            },
          })
        function formatDate(date) {
            const year = date.getFullYear();
            const month = String(date.getMonth() + 1).padStart(2, '0');
            const day = String(date.getDate()).padStart(2, '0');
            return `${day}.${month}.${year}`;
        }
        
        function formatBooking(booking, index) {
            const { user_name, booking_date, time, hours, table } = booking.dataValues;
            const formattedDate = formatDate(booking_date);
            
            return `Запись ${index + 1}:
            • Имя: ${user_name}
            • Дата: ${formattedDate}
            • Время: ${time}
            • Стол: ${table}
            • Часы: ${hours}\n`;
        }
        
        let message = "Твои брони:\n\n";
        userBookings.forEach((booking, index) => {
          message += formatBooking(booking, index);
        });

        // Отправляем данные пользователю
        await bot.sendMessage(chatId, message, {
          parse_mode: 'HTML', 
          no_webpage:true, 
          disable_web_page_preview:true, 
          link_preview_options: {is_disabled: true},
          reply_markup: {
            keyboard: [
                [{ text: 'Прикинуть кий к носу', web_app: { url: `${WEB_APP_URL}?user_id=${chatId}` } }],
            ],
            "resize_keyboard": true,
            "one_time_keyboard": false,
            "selective": false,
            "is_persistent": true,
          }
        });
    }
    if (text === '/test') {
      const message = `👋 Привет, друг! Добро пожаловать в Mini App 👇`;
      const options = {
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: '🚀 Открыть Mini App',
                web_app: {
                  url: `${WEB_APP_URL}?user_id=${chatId}` ,
                },
              },
            ],
          ],
        },
      };

      await bot.sendMessage(chatId, message, options); 
    }

    if (msg?.web_app_data?.data) {
        try {
            const data = JSON.parse(msg.web_app_data.data);
            let prefix = parseFloat(data?.hours) > 1 ? 'часа' : 'час';
            let errMessage = ''
            const dateString = data.date;
            const [year, month, day] = dateString.split('-');
            const formattedDate = `${day}.${month}.${year}`;
            let clubId;

            switch (data.club) {
              case 'Каменноостровский 26-28':
                clubId = 'kiks2'
                break;
              case 'Марата 56-58':
                clubId = 'kiks1'
                break;
              case 'Севкабель':
                clubId = 'kiks3'
                break;
              case 'НеКикс':
                clubId = 'kiks4'
                break;
            }

            let tableName;
            if (data.table == 8 && clubId === 'kiks2') {
                tableName = 'DARK ROOM'
            } else if (data.table == 9 && clubId === 'kiks2') {
                tableName = 'WOOD ROOM'
            } else {
                tableName = `стол № ${data.table}`
            }

            let kiksManager = ''
            let communicationMethod = 'напиши'
            let bookHoldingMessage = ', он держит бронь только 15 минут.'
            if (clubId === 'kiks2') {
              kiksManager = `<a href="https://t.me/KiksPetra">Киксу</a>`
            } else if (clubId === 'kiks1') {
              kiksManager = `<a href="https://t.me/kiks_book">Киксу</a>`
            } else if (clubId === 'kiks4') {
              kiksManager = `напиши <a href="https://t.me/NeKiks57">Киксу</a> или позвони в клуб: 8 (981) 809-41-90.`
              communicationMethod = ''
              bookHoldingMessage = '\nМы держим бронь только 15 минут.'
            } else if (clubId === 'kiks3') {
              kiksManager = `напиши <a href="https://t.me/kiksEstcable">Киксу</a> или позвони в клуб: 8 (992) 168-88-77.`
              communicationMethod = ''
              bookHoldingMessage = '\nМы держим бронь только 15 минут.'
            }

            let infoMessage = `\nОбщая информация:\n• ${data.club}\n• ${formattedDate}\n• ${data.time}\n• ${tableName}\n• ${data.hours} ${prefix}`

            let infoMessageVip = ''
            if (clubId === 'kiks2' && (data.table == 8 || data.table == 9)) {
                infoMessageVip = `Стоимость бронирования VIP комнаты 1000 день/2000 вечер.\n`
            }

            let infoMessage1 
            switch (clubId) {
              case 'kiks1':
                infoMessage1 = `У нас есть кухня до 22:30 (пт, сб - до 00:30) и пивной крафтовый бар. Просим не приносить свою еду и напитки.\nОбращаем ваше внимание, что в счет для компаний от 6 человек включен сервисный сбор в размере 10% на кухню и бар.`
                break;
              case 'kiks2':
                infoMessage1 =`У нас есть кухня (полный день)  и пивной крафтовый бар. Просим не приносить свою еду и напитки.\nОбращаем ваше внимание, что в счет для компаний от 6 человек включен сервисный сбор в размере 10% на кухню и бар.`
                break;
              case 'kiks3':
                infoMessage1 =`У нас есть кухня (вс-чт: до 22:30, пт,сб до 1:30) и пивной крафтовый бар. Просим не приносить свою еду и напитки.\nОбращаем ваше внимание, что в счет для компаний от 6 человек включен сервисный сбор в размере 10% на кухню и бар.`
                break;
              case 'kiks4':
                infoMessage1 =`У нас есть бар с коктейлями, крепким алкоголем и кальяном. Кухня работает с открытия до закрытия (18:00-06:00). Просим не приносить свою еду и напитки.\nОбращаем ваше внимание, что в счет для компаний от 6 человек включен сервисный сбор в размере 10% на кухню и бар`
                break;
            }

            let infoMessage2 = `P.S. Если ты опаздываешь, ${communicationMethod} ${kiksManager}${bookHoldingMessage}`
            let finalMessage = `${data.name}, это успех!${infoMessage}\n\n${infoMessageVip}\n${infoMessage1}\n\n${infoMessage2}`

            //проверка на существование конфликта в базе данных
            try {
               // Копируем исходный объект даты
              const startDate = new Date(data.date);
              const endDate = new Date(data.date);
              startDate.setHours(0, 0, 0, 0);
              endDate.setHours(23, 59, 59, 999);

              let existingBookings  = await Booking.findAll({ 
                where: { 
                  club_id: clubId, 
                  table: data.table,
                  booking_date: {[Op.between]: [startDate, endDate]   }, 
                } 
              });

              let formattedBookings = existingBookings.map(booking => ({
                booking_id: booking.booking_id,
                booking_date: new Date(booking.booking_date).toLocaleDateString('en-CA'),
                time: booking.time,
                hours: booking.hours
              }));

              // Преобразует строку даты и времени в Date объект
              function parseDateTime(dateStr, timeStr) {
                  if (timeStr == '00:00:00' || timeStr == '01:00:00') {
                    dateStr = new Date(new Date(dateStr).setDate(new Date(dateStr).getDate() + 1)).toLocaleDateString('en-CA');
                  }
                  return new Date(`${dateStr}T${timeStr}`);
              }

              // Вычисляет конец бронирования (начало + hours)
              function getEndTime(start, hours) {
                  const end = new Date(start);
                  end.setHours(end.getHours() + hours);
                  return end;
              }

              // Проверяет пересечение двух интервалов
              function isOverlap(start1, end1, start2, end2) {
                  return start1 < end2 && start2 < end1;
              }

              function hasConflict(bookings, newBooking) {
                  const newStart = parseDateTime(newBooking.booking_date, newBooking.time);
                  const newEnd = getEndTime(newStart, newBooking.hours);

                  for (const booking of bookings) {
                      const existingStart = parseDateTime(booking.booking_date, booking.time);
                      const existingEnd = getEndTime(existingStart, booking.hours);

                      if (isOverlap(newStart, newEnd, existingStart, existingEnd)) {
                          return true; // Найден конфликт
                      }
                  }
                  return false; // Конфликтов нет
              }

              let newBooking = {
                  booking_date: new Date(data.date).toLocaleDateString('en-CA'),
                  time: data.time,
                  hours: data.hours,
              };

              if (hasConflict(formattedBookings, newBooking)) {
                await bot.sendMessage(chatId, 'Извини, кто-то уже забронировал стол на это время. Попробуй другой слот.',  {
                    reply_markup: {
                        keyboard: [
                            [{ text: 'Прикинуть кий к носу', web_app: { url: `${WEB_APP_URL}?user_id=${chatId}` } }],
                        ],
                        "resize_keyboard": true,
                        "selective": false,
                        "one_time_keyboard": false,
                        "is_persistent": true,
                    }
                });
                return;
              } 
            } catch (error) {
              console.error(error);
            }

            //проверка на существование брони в другом клубе
            try {
               // Копируем исходный объект даты
              const startDate = new Date(data.date);
              const endDate = new Date(data.date);
              startDate.setHours(0, 0, 0, 0);
              endDate.setHours(23, 59, 59, 999);

              let otherClubId = clubId === 'kiks2' ? 'kiks1' : 'kiks2';
              let clubName = clubId === 'kiks2' ? 'Каменноостровском' : 'Марата';
              let anotherClubName = clubId === 'kiks2' ? 'Марата' : 'Каменноостровском';

              let  anotherClubBooking  = await Booking.findOne({
                where: { 
                  chat_id: chatId,
                  club_id: otherClubId, 
                  time: {[Op.between]: [getBookingTime(data.time, -parseInt(data.hours)), getBookingTime(data.time, parseInt(data.hours))]},
                  booking_date: {[Op.between]: [startDate, endDate]   }, 
                } 
              });

              if (anotherClubBooking) {
                await bot.sendMessage(chatId, `Ты не можешь забронировать стол на ${clubName}, так как у тебя уже есть бронь на ${anotherClubName} в ${data.time} в этот день. Выбери слот на другое время (на пару часов позднее или раньше).`,  {
                    reply_markup: {
                        keyboard: [
                            [{ text: 'Прикинуть кий к носу', web_app: { url: `${WEB_APP_URL}?user_id=${chatId}` } }],
                        ],
                        "resize_keyboard": true,
                        "selective": false,
                        "one_time_keyboard": false,
                        "is_persistent": true,
                    }
                });
                return;
              } 
            } catch (error) {
              console.error(error);
            }

            //механизм бронирования
            let createdBooking = null;
            try {
                // 1. Создаём бронь
                createdBooking = await Booking.create({
                    chat_id: chatId,
                    user_name: data.name,
                    booking_date: data.date,
                    time: data.time,
                    hours: data.hours,
                    table: data.table,
                    dt_in: new Date().toLocaleString('ru-RU'),
                    club_id: clubId
                });

                if (!createdBooking) throw new Error('Не удалось записать бронь в базу данных');

                // 2. Обновляем пользователя
                await User.update(
                    { firstName: data.name, phone: data.phone },
                    { where: { chat_id: chatId } }
                );

                // 3. Пишем бронь в таблицу клуба
                try {
                  await bookTable(
                      formattedDate,
                      data.time,
                      data.table,
                      data.hours,
                      data.name,
                      clubId
                  );
                } catch (err) {
                  errMessage = err.message
                  throw new Error('Ошибка при записи в таблицу слотов');
                }

                // 4. Всё прошло успешно → отправляем сообщение
                // const spreadsheetId = clubId === 'kiks2' ? USER2_SHEET_ID : USER1_SHEET_ID;
                let spreadsheetId = getSheetId(clubId);
                const sheetLink = await getSheetLink(formattedDate, spreadsheetId);
                const BUTTONS_BOOK_READY = {
                    inline_keyboard: [
                        [{ text: 'проверить бронь', url: sheetLink }],
                        [{ text: 'отменить бронь', callback_data: `deleteBron_${data.table}__${formattedDate}__${data.time}__${data.hours}__${clubId}` }]
                    ]
                };

                await bot.sendMessage(chatId, finalMessage, {
                    parse_mode: 'HTML',
                    disable_web_page_preview: true,
                    reply_markup: BUTTONS_BOOK_READY
                });

                // 5. Дополнительный лог (не критично)
                try {
                    let bookingId = generateBookingId(chatId, formattedDate, data.time, data.table);
                    await appendRow(SERVICE_SHEET_ID, 'userBooking', [[
                        chatId, data.name, data.name, formattedDate, data.hours,
                        bookingId, data.time, data.phone, clubId, null
                    ]]);
                } catch (err) {
                    console.error('appendRow не выполнен:', err);
                }

            } catch (err) {
                console.error('Ошибка при бронировании:', err);
                // если бронь была создана → удаляем
                if (createdBooking) {
                    try {
                        await Booking.destroy({ where: { booking_id: createdBooking.booking_id } });
                        console.log('Бронь откатилась вручную');
                    } catch (deleteErr) {
                        console.error('Не удалось удалить бронь вручную:', deleteErr);
                    }
                }

                // Сообщение пользователю
                await bot.sendMessage(chatId, '⚠️ Произошла ошибка при создании брони. Попробуй ещё раз или обратись к администратору клуба (@kiks_book или @kiksPetra).',
                    {
                      parse_mode: 'HTML', 
                      no_webpage:true, 
                      disable_web_page_preview:true, 
                      link_preview_options: {is_disabled: true},
                      reply_markup: {
                        keyboard: [
                            [{ text: 'Прикинуть кий к носу', web_app: { url: `${WEB_APP_URL}?user_id=${chatId}` } }],
                        ],
                        "resize_keyboard": true,
                        "one_time_keyboard": false,
                        "selective": false,
                        "is_persistent": true,
                      }
                    });

                // Лог ошибки
                try {
                    await appendRow(SERVICE_SHEET_ID, 'errors_log', [[chatId, String(err.message || err), new Date(), errMessage]]);
                } catch (logErr) {
                    console.error('Ошибка при логировании:', logErr);
                }
                return;
            }


        } catch (error) {
            console.error(error);
        }
    }
});

bot.on('callback_query', async (callbackQuery) => {
  console.log('here')
  let chat_id = callbackQuery.message.chat.id
  let messageText = callbackQuery.data

  try {
    if (messageText.includes('deleteBron')) {
      console.log(messageText)
      let tableNumDateTime = messageText.replace('deleteBron_','')
      let tableNum = tableNumDateTime.split('__')[0]
      let bookDate = tableNumDateTime.split('__')[1]
      let bookTime = tableNumDateTime.split('__')[2]
      let bookHours = tableNumDateTime.split('__')[3]
      let clubId = tableNumDateTime.split('__')[4]
      const originalDate = dateFromString(bookDate);

      // Копируем исходный объект даты
      const startDate = new Date(originalDate);
      const endDate = new Date(originalDate);
      startDate.setHours(0, 0, 0, 0);
      endDate.setHours(23, 59, 59, 999);

      let booking = await Booking.findOne({
        where: {
          chat_id: chat_id,
          booking_date: {[Op.between]: [startDate, endDate]   },
          time: bookTime,
          table: tableNum,
          club_id: clubId,
        },
      });

      await booking.destroy();

      let bookingId = generateBookingId(chat_id, bookDate, bookTime, tableNum)
      deleteUserBookingRow(bookingId)
      deleteBooking(bookDate, bookTime, tableNum, parseFloat(bookHours), clubId)
      editMessage(chat_id, callbackQuery.message.message_id, `Ты отменил бронь на ${bookDate} с ${bookTime}`)
    }
  } catch (error) {
    // Получаем chat_id из callbackQuery, если он доступен
    const chatId = callbackQuery?.message?.chat?.id || 'unknown';
    
    // Создаем объект с деталями ошибки
    const errorDetails = {
      chat_id: chatId,
      error_message: error.message,
      timestamp: new Date().toISOString()
    };
    
    console.error('Callback error:', errorDetails);
    
    try {
      await appendRow(SERVICE_SHEET_ID, 'errors_log', [[
        chatId, 
        `Ошибка при удалении брони: ${JSON.stringify(errorDetails)}`
      ]]);
    } catch (logErr) {
      console.error('Ошибка при логировании:', logErr);
    }

    try {
      await bot.answerCallbackQuery(callbackQuery.id, {
        text: 'Произошла ошибка, попробуйте позже',
        show_alert: true
      });
    } catch (e) {
      console.error('Failed to send error to user:', e);
    }
  } finally {
    // Принудительно освобождаем ресурсы
    if (callbackQuery.message) {
      callbackQuery.message = null;
    }
  }
});