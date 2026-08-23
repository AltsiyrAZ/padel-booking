export type BookingStatus = 'pending' | 'confirmed' | 'rejected' | 'cancelled'

export type Venue = {
  id: string
  name: string
  address: string | null
  city: string | null
  phone: string | null
  email: string | null
  open_time: string
  close_time: string
  slot_minutes: number
}

export type Court = {
  id: string
  venue_id: string
  name: string
  surface_type: string | null
  is_indoor: boolean
  price_per_hour: number
  is_active: boolean
}

export type Booking = {
  id: string
  user_id: string
  court_id: string
  booking_date: string
  start_time: string
  end_time: string
  total_price: number
  status: BookingStatus
  notes: string | null
  created_at: string
}

export type Profile = {
  id: string
  full_name: string
  phone: string
  email: string | null
}

export type Slot = {
  start: string // "HH:MM"
  end: string   // "HH:MM"
  available: boolean
  past: boolean
}
