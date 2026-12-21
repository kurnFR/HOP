'use strict';

// Monthly PERIODE data. A window covers inclusive months in one calendar year.
const MONTHS = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');

function timeWindow(preset, year, month) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError('Expected an integer year and a month from 1 to 12');
  }
  if (preset === 'MONTH') return { year, start: month, end: month };
  if (preset === 'YTD') return { year, start: 1, end: month };
  throw new RangeError('Expected MONTH or YTD');
}

function compareWindow(preset, window, mode) {
  const { year, end } = window;
  if (mode !== 'prev' && mode !== 'yoy') throw new RangeError('Expected prev or yoy');
  if (preset === 'MONTH' && mode === 'prev') {
    return end === 1 ? timeWindow('MONTH', year - 1, 12) : timeWindow('MONTH', year, end - 1);
  }
  // Both YTD comparisons cover the same months in the previous year.
  return timeWindow(preset, year - 1, end);
}

function windowLabel({ year, start, end }) {
  const first = MONTHS[start - 1];
  const label = start === end ? first : first + '–' + MONTHS[end - 1];
  return label + ' ' + year;
}

function growth(current, previous) {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) return null;
  return (current - previous) / Math.abs(previous) * 100;
}

module.exports = { timeWindow, compareWindow, windowLabel, growth };
