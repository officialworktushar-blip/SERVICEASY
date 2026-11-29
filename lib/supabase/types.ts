export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type UserRole = 'customer' | 'responder' | 'admin';
export type BookingStatus =
  | 'pending_payment'
  | 'searching'
  | 'accepted'
  | 'on_the_way'
  | 'arrived'
  | 'picked_up'
  | 'completed'
  | 'cancelled'
  | 'no_ambulance_found';
export type RequestStatus = 'pending' | 'accepted' | 'rejected' | 'expired';
export type PaymentStatus = 'created' | 'authorized' | 'captured' | 'failed' | 'refunded';
export type DocumentsStatus = 'pending' | 'verified' | 'rejected';

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          role: UserRole;
          full_name: string | null;
          phone: string | null;
          avatar_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          role?: UserRole;
          full_name?: string | null;
          phone?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          role?: UserRole;
          full_name?: string | null;
          phone?: string | null;
          avatar_url?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      ambulance_categories: {
        Row: {
          id: string;
          name: string;
          slug: string;
          description: string;
          icon: string;
          base_price: number;
          per_km_rate: number;
          active: boolean;
          enquiry_only: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          description?: string;
          icon?: string;
          base_price?: number;
          per_km_rate?: number;
          active?: boolean;
          enquiry_only?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          slug?: string;
          description?: string;
          icon?: string;
          base_price?: number;
          per_km_rate?: number;
          active?: boolean;
          enquiry_only?: boolean;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      ambulances: {
        Row: {
          id: string;
          vehicle_number: string;
          category_id: string;
          responder_id: string | null;
          base_lat: number;
          base_lng: number;
          base_location: string | null;
          disabled: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          vehicle_number: string;
          category_id: string;
          responder_id?: string | null;
          base_lat: number;
          base_lng: number;
          base_location?: string | null;
          disabled?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          vehicle_number?: string;
          category_id?: string;
          responder_id?: string | null;
          base_lat?: number;
          base_lng?: number;
          base_location?: string | null;
          disabled?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      responders: {
        Row: {
          id: string;
          profile_id: string;
          category_id: string;
          vehicle_number: string;
          approved: boolean;
          suspended: boolean;
          online: boolean;
          busy: boolean;
          documents_status: DocumentsStatus;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          profile_id: string;
          category_id: string;
          vehicle_number: string;
          approved?: boolean;
          suspended?: boolean;
          online?: boolean;
          busy?: boolean;
          documents_status?: DocumentsStatus;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          category_id?: string;
          vehicle_number?: string;
          approved?: boolean;
          suspended?: boolean;
          online?: boolean;
          busy?: boolean;
          documents_status?: DocumentsStatus;
          updated_at?: string;
        };
        Relationships: [];
      };
      responder_locations: {
        Row: {
          responder_id: string;
          lat: number;
          lng: number;
          location: string | null;
          accuracy_m: number | null;
          heading: number | null;
          speed_mps: number | null;
          updated_at: string;
        };
        Insert: {
          responder_id: string;
          lat: number;
          lng: number;
          location?: string | null;
          accuracy_m?: number | null;
          heading?: number | null;
          speed_mps?: number | null;
          updated_at?: string;
        };
        Update: {
          lat?: number;
          lng?: number;
          location?: string | null;
          accuracy_m?: number | null;
          heading?: number | null;
          speed_mps?: number | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      responder_location_history: {
        Row: {
          id: string;
          responder_id: string;
          lat: number;
          lng: number;
          accuracy_m: number | null;
          heading: number | null;
          speed_mps: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          responder_id: string;
          lat: number;
          lng: number;
          accuracy_m?: number | null;
          heading?: number | null;
          speed_mps?: number | null;
          created_at?: string;
        };
        Update: {
          responder_id?: string;
          lat?: number;
          lng?: number;
          accuracy_m?: number | null;
          heading?: number | null;
          speed_mps?: number | null;
        };
        Relationships: [];
      };
      hospitals: {
        Row: {
          id: string;
          name: string;
          address: string;
          phone: string | null;
          type: string;
          emergency_available: boolean;
          lat: number;
          lng: number;
          location: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          address: string;
          phone?: string | null;
          type?: string;
          emergency_available?: boolean;
          lat: number;
          lng: number;
          location?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          address?: string;
          phone?: string | null;
          type?: string;
          emergency_available?: boolean;
          lat?: number;
          lng?: number;
          location?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      bookings: {
        Row: {
          id: string;
          public_token: string;
          customer_id: string;
          customer_name: string;
          customer_phone: string;
          category_id: string;
          pickup_lat: number;
          pickup_lng: number;
          pickup_address: string;
          pickup_location: string | null;
          hospital_id: string | null;
          hospital_name: string;
          hospital_address: string | null;
          hospital_lat: number | null;
          hospital_lng: number | null;
          distance_km: number;
          booking_fee: number;
          distance_fare: number;
          total_fare: number;
          status: BookingStatus;
          search_radius_km: number;
          search_round: number;
          accepted_responder_id: string | null;
          expires_at: string | null;
          refund_flagged: boolean;
          cancellation_reason: string | null;
          created_at: string;
          updated_at: string;
          completed_at: string | null;
        };
        Insert: {
          id?: string;
          public_token: string;
          customer_id: string;
          customer_name: string;
          customer_phone: string;
          category_id: string;
          pickup_lat: number;
          pickup_lng: number;
          pickup_address: string;
          pickup_location?: string | null;
          hospital_id?: string | null;
          hospital_name: string;
          hospital_address?: string | null;
          hospital_lat?: number | null;
          hospital_lng?: number | null;
          distance_km?: number;
          booking_fee?: number;
          distance_fare?: number;
          total_fare?: number;
          status?: BookingStatus;
          search_radius_km?: number;
          search_round?: number;
          accepted_responder_id?: string | null;
          expires_at?: string | null;
          refund_flagged?: boolean;
          cancellation_reason?: string | null;
          created_at?: string;
          updated_at?: string;
          completed_at?: string | null;
        };
        Update: {
          customer_name?: string;
          customer_phone?: string;
          category_id?: string;
          pickup_lat?: number;
          pickup_lng?: number;
          pickup_address?: string;
          hospital_id?: string | null;
          hospital_name?: string;
          hospital_address?: string | null;
          hospital_lat?: number | null;
          hospital_lng?: number | null;
          distance_km?: number;
          booking_fee?: number;
          distance_fare?: number;
          total_fare?: number;
          status?: BookingStatus;
          search_radius_km?: number;
          search_round?: number;
          accepted_responder_id?: string | null;
          expires_at?: string | null;
          refund_flagged?: boolean;
          cancellation_reason?: string | null;
          completed_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      booking_requests: {
        Row: {
          id: string;
          booking_id: string;
          responder_id: string;
          status: RequestStatus;
          distance_km: number;
          notified_at: string;
          responded_at: string | null;
        };
        Insert: {
          id?: string;
          booking_id: string;
          responder_id: string;
          status?: RequestStatus;
          distance_km?: number;
          notified_at?: string;
          responded_at?: string | null;
        };
        Update: {
          status?: RequestStatus;
          responded_at?: string | null;
        };
        Relationships: [];
      };
      payments: {
        Row: {
          id: string;
          booking_id: string;
          razorpay_order_id: string;
          razorpay_payment_id: string | null;
          razorpay_signature: string | null;
          amount: number;
          currency: string;
          status: PaymentStatus;
          failure_reason: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          booking_id: string;
          razorpay_order_id: string;
          razorpay_payment_id?: string | null;
          razorpay_signature?: string | null;
          amount: number;
          currency?: string;
          status?: PaymentStatus;
          failure_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          razorpay_payment_id?: string | null;
          razorpay_signature?: string | null;
          status?: PaymentStatus;
          failure_reason?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      refunds: {
        Row: {
          id: string;
          payment_id: string;
          booking_id: string;
          amount: number;
          reason: string;
          status: 'pending' | 'processed' | 'failed';
          razorpay_refund_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          payment_id: string;
          booking_id: string;
          amount: number;
          reason: string;
          status?: 'pending' | 'processed' | 'failed';
          razorpay_refund_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: 'pending' | 'processed' | 'failed';
          razorpay_refund_id?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      settings: {
        Row: {
          key: string;
          value: Json;
          description: string;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          key: string;
          value: Json;
          description?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          value?: Json;
          description?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: string;
          admin_id: string;
          action: string;
          entity_type: string;
          entity_id: string | null;
          changes: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          admin_id: string;
          action: string;
          entity_type: string;
          entity_id?: string | null;
          changes?: Json;
          created_at?: string;
        };
        Update: {
          action?: string;
          entity_type?: string;
          entity_id?: string | null;
          changes?: Json;
        };
        Relationships: [];
      };
      rate_limits: {
        Row: {
          key: string;
          count: number;
          window_start: string;
        };
        Insert: {
          key: string;
          count?: number;
          window_start?: string;
        };
        Update: {
          count?: number;
          window_start?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      accept_booking: {
        Args: { p_booking_id: string; p_responder_id: string };
        Returns: Json;
      };
      reject_booking: {
        Args: { p_booking_id: string; p_responder_id: string };
        Returns: Json;
      };
      dispatch_candidates: {
        Args: {
          p_pickup_lat: number;
          p_pickup_lng: number;
          p_category_id: string;
          p_radius_km: number;
          p_limit: number;
        };
        Returns: { responder_id: string; distance_km: number; lat: number; lng: number }[];
      };
      consume_rate_limit: {
        Args: { p_key: string; p_limit: number; p_window_seconds: number };
        Returns: boolean;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
