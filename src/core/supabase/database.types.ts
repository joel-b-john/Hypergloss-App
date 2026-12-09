export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type UserRole = 'owner' | 'manager' | 'staff';

export type VehicleType = 'sedan' | 'suv' | 'truck' | 'hatchback' | 'van' | 'motorcycle' | 'other';

export type ServiceCategory = 'exterior' | 'interior' | 'full_detail' | 'coating' | 'addon';

export type WashJobStatus =
  'queued' | 'in_progress' | 'quality_check' | 'ready' | 'delivered' | 'cancelled';

export type WashJobPriority = 'normal' | 'vip' | 'express';

export type PaymentStatus = 'unpaid' | 'partial' | 'paid';

export type PaymentMethod = 'cash' | 'card' | 'upi_transfer' | 'wallet';

export type AttendanceStatus = 'checked_in' | 'checked_out' | 'corrected' | 'absent';

export type ExpenseCategory =
  | 'supplies'
  | 'water_electricity'
  | 'rent'
  | 'equipment'
  | 'salaries'
  | 'maintenance'
  | 'marketing'
  | 'other';

export interface Database {
  public: {
    Tables: {
      shop_settings: {
        Row: {
          id: boolean;
          shop_name: string;
          currency_code: string;
          locale: string;
          timezone: string;
          tax_rate_pct: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: boolean;
          shop_name?: string;
          currency_code?: string;
          locale?: string;
          timezone?: string;
          tax_rate_pct?: number;
        };
        Update: {
          shop_name?: string;
          currency_code?: string;
          locale?: string;
          timezone?: string;
          tax_rate_pct?: number;
        };
        Relationships: [];
      };
      staff_profiles: {
        Row: {
          id: string;
          full_name: string;
          email: string;
          phone: string | null;
          role: UserRole;
          is_active: boolean;
          avatar_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name: string;
          email: string;
          phone?: string | null;
          role?: UserRole;
          is_active?: boolean;
          avatar_url?: string | null;
        };
        Update: {
          full_name?: string;
          email?: string;
          phone?: string | null;
          role?: UserRole;
          is_active?: boolean;
          avatar_url?: string | null;
        };
        Relationships: [];
      };
      staff_compensation: {
        Row: {
          staff_id: string;
          hourly_rate: number;
          commission_pct: number;
          hr_notes: string | null;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: {
          staff_id: string;
          hourly_rate?: number;
          commission_pct?: number;
          hr_notes?: string | null;
          updated_by?: string | null;
        };
        Update: {
          hourly_rate?: number;
          commission_pct?: number;
          hr_notes?: string | null;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      customers: {
        Row: {
          id: string;
          full_name: string;
          phone: string;
          normalized_phone: string | null;
          email: string | null;
          notes: string | null;
          is_archived: boolean;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          full_name: string;
          phone: string;
          email?: string | null;
          notes?: string | null;
          is_archived?: boolean;
          created_by?: string | null;
        };
        Update: {
          full_name?: string;
          phone?: string;
          email?: string | null;
          notes?: string | null;
          is_archived?: boolean;
        };
        Relationships: [];
      };
      vehicles: {
        Row: {
          id: string;
          customer_id: string;
          plate_number: string;
          normalized_plate: string | null;
          make: string;
          model: string;
          color: string | null;
          vehicle_type: VehicleType;
          model_year: number | null;
          notes: string | null;
          is_archived: boolean;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          customer_id: string;
          plate_number: string;
          make: string;
          model: string;
          color?: string | null;
          vehicle_type?: VehicleType;
          model_year?: number | null;
          notes?: string | null;
          is_archived?: boolean;
          created_by?: string | null;
        };
        Update: {
          customer_id?: string;
          plate_number?: string;
          make?: string;
          model?: string;
          color?: string | null;
          vehicle_type?: VehicleType;
          model_year?: number | null;
          notes?: string | null;
          is_archived?: boolean;
        };
        Relationships: [];
      };
      services: {
        Row: {
          id: string;
          name: string;
          description: string | null;
          category: ServiceCategory;
          base_price: number;
          estimated_minutes: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string | null;
          category?: ServiceCategory;
          base_price: number;
          estimated_minutes?: number;
          is_active?: boolean;
        };
        Update: {
          name?: string;
          description?: string | null;
          category?: ServiceCategory;
          base_price?: number;
          estimated_minutes?: number;
          is_active?: boolean;
        };
        Relationships: [];
      };
      wash_jobs: {
        Row: {
          id: string;
          job_number: string;
          customer_id: string;
          vehicle_id: string;
          assigned_staff_id: string | null;
          status: WashJobStatus;
          priority: WashJobPriority;
          subtotal_amount: number;
          discount_amount: number;
          tax_amount: number;
          total_amount: number;
          paid_amount: number;
          balance_due: number;
          payment_status: PaymentStatus;
          notes: string | null;
          photo_path: string | null;
          scheduled_for: string | null;
          started_at: string | null;
          completed_at: string | null;
          delivered_at: string | null;
          cancelled_at: string | null;
          cancel_reason: string | null;
          is_archived: boolean;
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      wash_job_items: {
        Row: {
          id: string;
          wash_job_id: string;
          service_id: string;
          service_name_snapshot: string;
          unit_price_snapshot: number;
          quantity: number;
          line_total: number;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      wash_job_status_history: {
        Row: {
          id: string;
          wash_job_id: string;
          from_status: WashJobStatus | null;
          to_status: WashJobStatus;
          changed_by: string;
          note: string | null;
          changed_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      payments: {
        Row: {
          id: string;
          wash_job_id: string;
          idempotency_key: string;
          amount: number;
          method: PaymentMethod;
          reference_number: string | null;
          notes: string | null;
          received_by: string;
          paid_at: string;
          is_voided: boolean;
          void_reason: string | null;
          voided_by: string | null;
          voided_at: string | null;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      attendance_records: {
        Row: {
          id: string;
          staff_id: string;
          work_date: string;
          check_in_at: string;
          check_out_at: string | null;
          worked_minutes: number | null;
          status: AttendanceStatus;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      attendance_audit_logs: {
        Row: {
          id: string;
          attendance_id: string;
          corrected_by: string;
          previous_check_in: string;
          previous_check_out: string | null;
          new_check_in: string;
          new_check_out: string | null;
          reason: string;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      expenses: {
        Row: {
          id: string;
          category: ExpenseCategory;
          title: string;
          amount: number;
          expense_date: string;
          vendor: string | null;
          receipt_path: string | null;
          notes: string | null;
          is_archived: boolean;
          recorded_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          category: ExpenseCategory;
          title: string;
          amount: number;
          expense_date: string;
          vendor?: string | null;
          receipt_path?: string | null;
          notes?: string | null;
          is_archived?: boolean;
          recorded_by: string;
        };
        Update: {
          category?: ExpenseCategory;
          title?: string;
          amount?: number;
          expense_date?: string;
          vendor?: string | null;
          receipt_path?: string | null;
          notes?: string | null;
          is_archived?: boolean;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: string;
          actor_id: string | null;
          action: string;
          entity_type: string;
          entity_id: string | null;
          metadata: Json;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      create_wash_job: {
        Args: {
          p_customer_id: string;
          p_vehicle_id: string;
          p_service_items: Json;
          p_assigned_staff_id?: string | null;
          p_priority?: WashJobPriority;
          p_discount_amount?: number;
          p_notes?: string | null;
          p_scheduled_for?: string | null;
        };
        Returns: string;
      };
      transition_wash_job_status: {
        Args: {
          p_wash_job_id: string;
          p_next_status: WashJobStatus;
          p_note?: string | null;
          p_assigned_staff_id?: string | null;
        };
        Returns: Database['public']['Tables']['wash_jobs']['Row'];
      };
      record_payment: {
        Args: {
          p_wash_job_id: string;
          p_amount: number;
          p_method: PaymentMethod;
          p_idempotency_key: string;
          p_reference_number?: string | null;
          p_notes?: string | null;
        };
        Returns: Database['public']['Tables']['payments']['Row'];
      };
      void_payment: {
        Args: {
          p_payment_id: string;
          p_reason: string;
        };
        Returns: Database['public']['Tables']['payments']['Row'];
      };
      clock_in_staff: {
        Args: { p_notes?: string | null };
        Returns: Database['public']['Tables']['attendance_records']['Row'];
      };
      clock_out_staff: {
        Args: { p_notes?: string | null };
        Returns: Database['public']['Tables']['attendance_records']['Row'];
      };
      correct_attendance: {
        Args: {
          p_attendance_id: string;
          p_new_check_in: string;
          p_new_check_out: string | null;
          p_reason: string;
        };
        Returns: Database['public']['Tables']['attendance_records']['Row'];
      };
      mark_staff_attendance: {
        Args: {
          p_staff_id: string;
          p_action: string;
          p_work_date?: string | null;
          p_notes?: string | null;
        };
        Returns: Database['public']['Tables']['attendance_records']['Row'];
      };
      update_staff_account: {
        Args: {
          p_staff_id: string;
          p_role: UserRole;
          p_is_active: boolean;
          p_hourly_rate?: number | null;
        };
        Returns: Database['public']['Tables']['staff_profiles']['Row'];
      };
      link_staff_profile_by_email: {
        Args: {
          p_email: string;
          p_full_name: string;
          p_role?: UserRole;
          p_phone?: string | null;
          p_hourly_rate?: number | null;
        };
        Returns: Database['public']['Tables']['staff_profiles']['Row'];
      };
      create_staff_user: {
        Args: {
          p_email: string;
          p_password: string;
          p_full_name: string;
          p_role?: UserRole;
          p_phone?: string | null;
          p_hourly_rate?: number | null;
        };
        Returns: Database['public']['Tables']['staff_profiles']['Row'];
      };
      get_dashboard_summary: {
        Args: { p_date?: string | null };
        Returns: Json;
      };
      get_financial_report: {
        Args: { p_start_date: string; p_end_date: string };
        Returns: Json;
      };
    };
    Enums: {
      user_role: UserRole;
      vehicle_type: VehicleType;
      service_category: ServiceCategory;
      wash_job_status: WashJobStatus;
      wash_job_priority: WashJobPriority;
      payment_status: PaymentStatus;
      payment_method: PaymentMethod;
      attendance_status: AttendanceStatus;
      expense_category: ExpenseCategory;
    };
    CompositeTypes: Record<string, never>;
  };
}
