import React from 'react'
import DatePickerLib from 'react-datepicker'
import 'react-datepicker/dist/react-datepicker.css'
import './DatePicker.css'

const DATE_FORMAT_DISPLAY = 'dd MMM yyyy'

const popperStyles = {
  '--react-datepicker-bg': 'var(--card)',
  '--react-datepicker-text': 'var(--text)',
  '--react-datepicker-border': 'var(--border)',
  '--react-datepicker-accent': '#6366F1',
}

export function DatePicker({ value, onChange, placeholder, disabled, minDate, maxDate, id }) {
  const valueDate = value ? (typeof value === 'string' ? new Date(value) : value) : null
  const isValid = valueDate && !isNaN(valueDate.getTime())

  const handleChange = (date) => {
    if (!date) {
      onChange('')
      return
    }
    onChange(date.toISOString())
  }

  return (
    <div style={popperStyles} className="patfit-datepicker-wrap">
      <DatePickerLib
        id={id}
        selected={isValid ? valueDate : null}
        onChange={handleChange}
        dateFormat={DATE_FORMAT_DISPLAY}
        placeholderText={placeholder || ''}
        disabled={disabled}
        minDate={minDate}
        maxDate={maxDate}
        showPopperArrow={false}
        className="patfit-datepicker-input"
        calendarClassName="patfit-datepicker-calendar"
        wrapperClassName="patfit-datepicker-wrapper"
        popperClassName="patfit-datepicker-popper"
        popperPlacement="bottom-start"
      />
    </div>
  )
}
