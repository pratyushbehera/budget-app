const { isObjectIdOrHexString } = require('mongoose');
const { paise } = require('./groupLedger');
const Category = require('../models/Category');

function validDate(date) {
  return typeof date === 'string' && /^[1-9]\d{3}-\d\d-\d\d$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().startsWith(date);
}

function validEntry(amount, date) {
  return !!paise(amount) && validDate(date);
}

async function ownCategory(userId, categoryId) {
  if (!isObjectIdOrHexString(categoryId)) return null;
  return Category.findOne({ userId, _id:categoryId });
}
module.exports = { validDate, validEntry, ownCategory };
