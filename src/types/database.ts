import type {
  AmbulanceEquipment,
  ApprovalStatus,
  BookingStatus,
  PaymentStatus,
  RequestStatus,
  ResponderStatus,
  UserRole
} from '@/lib/enums';

export type {
  AmbulanceEquipment,
  ApprovalStatus,
  BookingStatus,
  PaymentStatus,
  RequestStatus,
  ResponderStatus,
  UserRole
} from '@/lib/enums';

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];
export type DocumentsStatus = ApprovalStatus;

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
          per_km_price: number;
          is_active: boolean;
          is_enquiry_only: boolean;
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
          per_km_price?: number;
          is_active?: boolean;
          is_enquiry_only?: boolean;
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
          per_km_price?: number;
          is_active?: boolean;
          is_enquiry_only?: boolean;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      responders: {
        Row: {
          id: string;
          profile_id: string;
          approval_status: ApprovalStatus;
          status: ResponderStatus;
          vehicle_number: string;
          category_id: string | null;
          license_no: string | null;
          documents: Json;
          last_seen_at: string | null;
          rejection_reason: string | null;
          approved_at: string | null;
          rejected_at: string | null;
          approved_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          profile_id: string;
          approval_status?: ApprovalStatus;
          status?: ResponderStatus;
          vehicle_number: string;
          category_id?: string | null;
          license_no?: string | null;
          documents?: Json;
          last_seen_at?: string | null;
          rejection_reason?: string | null;
          approved_at?: string | null;
          rejected_at?: string | null;
          approved_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          approval_status?: ApprovalStatus;
          status?: ResponderStatus;
          vehicle_number?: string;
          category_id?: string | null;
          license_no?: string | null;
          documents?: Json;
          last_seen_at?: string | null;
          rejection_reason?: string | null;
          approved_at?: string | null;
          rejected_at?: string | null;
          approved_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      vendors: {
        Row: {
          id: string;
          profile_id: string;
          business_name: string;
          owner_name: string;
          phone: string;
          email: string | null;
          address: string | null;
          city: string | null;
          gst_no: string | null;
          documents: Json;
          approval_status: ApprovalStatus;
          rejection_reason: string | null;
          approved_at: string | null;
          rejected_at: string | null;
          approved_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          profile_id: string;
          business_name: string;
          owner_name: string;
          phone: string;
          email?: string | null;
          address?: string | null;
          city?: string | null;
          gst_no?: string | null;
          documents?: Json;
          approval_status?: ApprovalStatus;
          rejection_reason?: string | null;
          approved_at?: string | null;
          rejected_at?: string | null;
          approved_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          business_name?: string;
          owner_name?: string;
          phone?: string;
          email?: string | null;
          address?: string | null;
          city?: string | null;
          gst_no?: string | null;
          documents?: Json;
          approval_status?: ApprovalStatus;
          rejection_reason?: string | null;
          approved_at?: string | null;
          rejected_at?: string | null;
          approved_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      ambulances: {
        Row: {
          id: string;
          category_id: string;
          vehicle_number: string;
          responder_id: string | null;
          station_address: string | null;
          station_lat: number;
          station_lng: number;
          station_location: string | null;
          is_active: boolean;
          vendor_id: string | null;
          model: string | null;
          year: number | null;
          equipment: string[];
          driver_name: string | null;
          driver_phone: string | null;
          driver_profile_id: string | null;
          documents: Json;
          verification_status: ApprovalStatus;
          rejection_reason: string | null;
          availability: ResponderStatus;
          created_by: string | null;
          rc_number: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          category_id: string;
          vehicle_number: string;
          responder_id?: string | null;
          station_address?: string | null;
          station_lat: number;
          station_lng: number;
          station_location?: string | null;
          is_active?: boolean;
          vendor_id?: string | null;
          model?: string | null;
          year?: number | null;
          equipment?: string[];
          driver_name?: string | null;
          driver_phone?: string | null;
          driver_profile_id?: string | null;
          documents?: Json;
          verification_status?: ApprovalStatus;
          rejection_reason?: string | null;
          availability?: ResponderStatus;
          created_by?: string | null;
          rc_number?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          category_id?: string;
          vehicle_number?: string;
          responder_id?: string | null;
          station_address?: string | null;
          station_lat?: number;
          station_lng?: number;
          station_location?: string | null;
          is_active?: boolean;
          vendor_id?: string | null;
          model?: string | null;
          year?: number | null;
          equipment?: string[];
          driver_name?: string | null;
          driver_phone?: string | null;
          driver_profile_id?: string | null;
          documents?: Json;
          verification_status?: ApprovalStatus;
          rejection_reason?: string | null;
          availability?: ResponderStatus;
          created_by?: string | null;
          rc_number?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      ambulance_locations: {
        Row: {
          ambulance_id: string;
          lat: number;
          lng: number;
          location: string | null;
          heading: number | null;
          speed: number | null;
          accuracy: number | null;
          updated_at: string;
        };
        Insert: {
          ambulance_id: string;
          lat: number;
          lng: number;
          location?: string | null;
          heading?: number | null;
          speed?: number | null;
          accuracy?: number | null;
          updated_at?: string;
        };
        Update: {
          lat?: number;
          lng?: number;
          location?: string | null;
          heading?: number | null;
          speed?: number | null;
          accuracy?: number | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      ambulance_location_history: {
        Row: {
          id: string;
          ambulance_id: string;
          lat: number;
          lng: number;
          location: string | null;
          heading: number | null;
          speed: number | null;
          accuracy: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          ambulance_id: string;
          lat: number;
          lng: number;
          location?: string | null;
          heading?: number | null;
          speed?: number | null;
          accuracy?: number | null;
          created_at?: string;
        };
        Update: {
          ambulance_id?: string;
          lat?: number;
          lng?: number;
          location?: string | null;
          heading?: number | null;
          speed?: number | null;
          accuracy?: number | null;
        };
        Relationships: [];
      };
      responder_locations: {
        Row: {
          responder_id: string;
          lat: number;
          lng: number;
          location: string | null;
          heading: number | null;
          speed: number | null;
          accuracy: number | null;
          updated_at: string;
        };
        Insert: {
          responder_id: string;
          lat: number;
          lng: number;
          location?: string | null;
          heading?: number | null;
          speed?: number | null;
          accuracy?: number | null;
          updated_at?: string;
        };
        Update: {
          lat?: number;
          lng?: number;
          location?: string | null;
          heading?: number | null;
          speed?: number | null;
          accuracy?: number | null;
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
          location: string | null;
          heading: number | null;
          speed: number | null;
          accuracy: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          responder_id: string;
          lat: number;
          lng: number;
          location?: string | null;
          heading?: number | null;
          speed?: number | null;
          accuracy?: number | null;
          created_at?: string;
        };
        Update: {
          responder_id?: string;
          lat?: number;
          lng?: number;
          location?: string | null;
          heading?: number | null;
          speed?: number | null;
          accuracy?: number | null;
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
          is_active: boolean;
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
          is_active?: boolean;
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
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      bookings: {
        Row: {
          id: string;
          tracking_token: string;
          customer_id: string | null;
          customer_name: string;
          customer_phone: string;
          category_id: string;
          pickup_lat: number;
          pickup_lng: number;
          pickup_address: string;
          pickup_location: string | null;
          hospital_id: string | null;
          destination_text: string | null;
          destination_lat: number | null;
          destination_lng: number | null;
          destination_location: string | null;
          distance_km: number;
          estimated_fare: number;
          booking_fee: number;
          status: BookingStatus;
          assigned_responder_id: string | null;
          assigned_vendor_id: string | null;
          assigned_ambulance_id: string | null;
          search_radius_km: number;
          search_started_at: string | null;
          accepted_at: string | null;
          on_the_way_at: string | null;
          arrived_at: string | null;
          picked_up_at: string | null;
          completed_at: string | null;
          cancelled_at: string | null;
          refund_flagged: boolean;
          cancellation_reason: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tracking_token?: string;
          customer_id?: string | null;
          customer_name: string;
          customer_phone: string;
          category_id: string;
          pickup_lat: number;
          pickup_lng: number;
          pickup_address: string;
          pickup_location?: string | null;
          hospital_id?: string | null;
          destination_text?: string | null;
          destination_lat?: number | null;
          destination_lng?: number | null;
          destination_location?: string | null;
          distance_km?: number;
          estimated_fare?: number;
          booking_fee?: number;
          status?: BookingStatus;
          assigned_responder_id?: string | null;
          assigned_vendor_id?: string | null;
          assigned_ambulance_id?: string | null;
          search_radius_km?: number;
          search_started_at?: string | null;
          accepted_at?: string | null;
          on_the_way_at?: string | null;
          arrived_at?: string | null;
          picked_up_at?: string | null;
          completed_at?: string | null;
          cancelled_at?: string | null;
          refund_flagged?: boolean;
          cancellation_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          tracking_token?: string;
          customer_id?: string | null;
          customer_name?: string;
          customer_phone?: string;
          category_id?: string;
          pickup_lat?: number;
          pickup_lng?: number;
          pickup_address?: string;
          hospital_id?: string | null;
          destination_text?: string | null;
          destination_lat?: number | null;
          destination_lng?: number | null;
          distance_km?: number;
          estimated_fare?: number;
          booking_fee?: number;
          status?: BookingStatus;
          assigned_responder_id?: string | null;
          assigned_vendor_id?: string | null;
          assigned_ambulance_id?: string | null;
          search_radius_km?: number;
          search_started_at?: string | null;
          accepted_at?: string | null;
          on_the_way_at?: string | null;
          arrived_at?: string | null;
          picked_up_at?: string | null;
          completed_at?: string | null;
          cancelled_at?: string | null;
          refund_flagged?: boolean;
          cancellation_reason?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      booking_requests: {
        Row: {
          id: string;
          booking_id: string;
          responder_id: string | null;
          vendor_id: string | null;
          suggested_ambulance_id: string | null;
          ambulance_id: string | null;
          status: RequestStatus;
          distance_km: number;
          sent_at: string;
          expires_at: string | null;
          responded_at: string | null;
        };
        Insert: {
          id?: string;
          booking_id: string;
          responder_id?: string | null;
          vendor_id?: string | null;
          suggested_ambulance_id?: string | null;
          ambulance_id?: string | null;
          status?: RequestStatus;
          distance_km?: number;
          sent_at?: string;
          expires_at?: string | null;
          responded_at?: string | null;
        };
        Update: {
          responder_id?: string | null;
          vendor_id?: string | null;
          suggested_ambulance_id?: string | null;
          ambulance_id?: string | null;
          status?: RequestStatus;
          distance_km?: number;
          expires_at?: string | null;
          responded_at?: string | null;
        };
        Relationships: [];
      };
      enquiries: {
        Row: {
          id: string;
          category_id: string;
          name: string;
          phone: string;
          details: string;
          status: 'new' | 'contacted' | 'closed';
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          category_id: string;
          name: string;
          phone: string;
          details: string;
          status?: 'new' | 'contacted' | 'closed';
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          category_id?: string;
          name?: string;
          phone?: string;
          details?: string;
          status?: 'new' | 'contacted' | 'closed';
          updated_at?: string;
        };
        Relationships: [];
      };
      payments: {
        Row: {
          id: string;
          booking_id: string;
          razorpay_order_id: string;
          razorpay_payment_id: string | null;
          amount: number;
          currency: string;
          status: PaymentStatus;
          raw: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          booking_id: string;
          razorpay_order_id: string;
          razorpay_payment_id?: string | null;
          amount: number;
          currency?: string;
          status?: PaymentStatus;
          raw?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          razorpay_payment_id?: string | null;
          amount?: number;
          status?: PaymentStatus;
          raw?: Json;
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
          idempotency_key: string | null;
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
          idempotency_key?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: 'pending' | 'processed' | 'failed';
          razorpay_refund_id?: string | null;
          idempotency_key?: string | null;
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
          admin_id: string | null;
          action: string;
          entity_type: string;
          entity_id: string | null;
          changes: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          admin_id?: string | null;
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
      find_auth_user_id_by_email: {
        Args: { p_email: string };
        Returns: string;
      };
      is_admin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      is_responder: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      is_vendor: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      current_vendor_id: {
        Args: Record<string, never>;
        Returns: string | null;
      };
      consume_rate_limit: {
        Args: { p_key: string; p_limit: number; p_window_seconds: number };
        Returns: boolean;
      };
      get_hospitals_near: {
        Args: { p_lat: number; p_lng: number; p_limit?: number };
        Returns: {
          id: string;
          name: string;
          address: string;
          phone: string | null;
          type: string;
          emergency_available: boolean;
          lat: number;
          lng: number;
          distance_km: number;
        }[];
      };
      get_public_hospitals: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          name: string;
          address: string;
          phone: string | null;
          type: string;
          emergency_available: boolean;
          lat: number | null;
          lng: number | null;
        }[];
      };
      find_nearby_responders: {
        Args: { p_booking_id: string; p_radius_km: number; p_limit?: number };
        Returns: {
          responder_id: string;
          distance_km: number;
          lat: number;
          lng: number;
        }[];
      };
      accept_booking: {
        Args: { p_booking_id: string; p_responder_id: string };
        Returns: boolean;
      };
      reject_booking_request: {
        Args: { p_request_id: string; p_responder_id: string };
        Returns: Json;
      };
      update_trip_status: {
        Args: { p_booking_id: string; p_new_status: string; p_responder_id?: string | null };
        Returns: boolean;
      };
      upsert_responder_location: {
        Args: {
          p_lat: number;
          p_lng: number;
          p_heading?: number | null;
          p_speed?: number | null;
          p_accuracy?: number | null;
          p_record_history?: boolean | null;
        };
        Returns: boolean;
      };
      mark_stale_responders_offline: {
        Args: { p_seconds?: number | null };
        Returns: number;
      };
      find_nearby_vendor_ambulances: {
        Args: { p_booking_id: string; p_radius_km: number; p_limit?: number };
        Returns: {
          vendor_id: string;
          ambulance_id: string;
          distance_km: number;
        }[];
      };
      accept_booking_by_vendor: {
        Args: { p_booking_id: string; p_ambulance_id: string; p_vendor_id?: string | null };
        Returns: Json;
      };
      update_trip_status_vendor: {
        Args: {
          p_booking_id: string;
          p_new_status: BookingStatus;
          p_actor_profile_id?: string | null;
        };
        Returns: Json;
      };
      upsert_ambulance_location: {
        Args: {
          p_ambulance_id: string;
          p_lat: number;
          p_lng: number;
          p_heading?: number | null;
          p_speed?: number | null;
          p_accuracy?: number | null;
        };
        Returns: void;
      };
      mark_stale_ambulances_offline: {
        Args: Record<string, never>;
        Returns: number;
      };
      create_booking: {
        Args: {
          p_customer_name: string;
          p_customer_phone: string;
          p_category_id: string;
          p_pickup_lat: number;
          p_pickup_lng: number;
          p_pickup_address: string;
          p_hospital_id?: string | null;
          p_destination_text?: string | null;
          p_destination_lat?: number | null;
          p_destination_lng?: number | null;
          p_distance_km?: number;
          p_estimated_fare?: number;
          p_booking_fee?: number;
        };
        Returns: Json;
      };
      confirm_booking_payment: {
        Args: {
          p_booking_id: string;
          p_razorpay_order_id: string;
          p_razorpay_payment_id: string;
          p_amount: number;
          p_raw?: Json;
        };
        Returns: Json;
      };
      record_razorpay_payment: {
        Args: {
          p_order_id: string;
          p_payment_id: string;
          p_amount: number;
          p_raw?: Json;
          p_failed?: boolean;
        };
        Returns: Json;
      };
      get_booking_by_token: {
        Args: { p_token: string };
        Returns: Json;
      };
      get_booking_live_location: {
        Args: { p_token: string };
        Returns: Json;
      };
      cancel_booking_by_token: {
        Args: { p_token: string; p_reason?: string | null };
        Returns: Json;
      };
      admin_assign_responder: {
        Args: { p_booking_id: string; p_responder_id: string };
        Returns: Json;
      };
      admin_reassign_responder: {
        Args: { p_booking_id: string; p_responder_id: string };
        Returns: Json;
      };
      admin_cancel_booking: {
        Args: { p_booking_id: string; p_reason?: string | null };
        Returns: Json;
      };
      admin_claim_refund: {
        Args: {
          p_payment_id: string;
          p_amount: number;
          p_reason: string;
          p_idempotency_key: string;
        };
        Returns: Array<{
          id: string;
          payment_id: string;
          booking_id: string;
          amount: number;
          reason: string;
          status: string;
          razorpay_refund_id: string | null;
          idempotency_key: string | null;
        }>;
      };
    };
    Enums: {
      user_role: UserRole;
      booking_status: BookingStatus;
      responder_status: ResponderStatus;
      request_status: RequestStatus;
      payment_status: PaymentStatus;
      approval_status: ApprovalStatus;
    };
    CompositeTypes: Record<string, never>;
  };
}

export type Profile = Database['public']['Tables']['profiles']['Row'];
export type AmbulanceCategory = Database['public']['Tables']['ambulance_categories']['Row'];
export type Responder = Database['public']['Tables']['responders']['Row'];
export type Vendor = Database['public']['Tables']['vendors']['Row'];
export type Ambulance = Database['public']['Tables']['ambulances']['Row'];
export type AmbulanceLocation = Database['public']['Tables']['ambulance_locations']['Row'];
export type AmbulanceLocationHistory = Database['public']['Tables']['ambulance_location_history']['Row'];
export type ResponderLocation = Database['public']['Tables']['responder_locations']['Row'];
export type Hospital = Database['public']['Tables']['hospitals']['Row'];
export type Booking = Database['public']['Tables']['bookings']['Row'];
export type BookingRequest = Database['public']['Tables']['booking_requests']['Row'];
export type Enquiry = Database['public']['Tables']['enquiries']['Row'];
export type Payment = Database['public']['Tables']['payments']['Row'];
export type Refund = Database['public']['Tables']['refunds']['Row'];
export type Setting = Database['public']['Tables']['settings']['Row'];
export type AuditLog = Database['public']['Tables']['audit_logs']['Row'];
