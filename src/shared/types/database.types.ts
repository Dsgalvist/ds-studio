
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "companies": {
                  Row: {
                    "address": string | null,"city": string | null,"created_at": string,"id": string,"logo_url": string | null,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"city"?: string | null,"created_at"?: string,"id"?: string,"logo_url"?: string | null,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"city"?: string | null,"created_at"?: string,"id"?: string,"logo_url"?: string | null,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"deliveries": {
                  Row: {
                    "created_at": string,"created_by": string,"delivered_at": string | null,"description": string | null,"id": string,"project_id": string,"scheduled_at": string | null,"status": Database["public"]['Enums']["delivery_status"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by": string,"delivered_at"?: string | null,"description"?: string | null,"id"?: string,"project_id": string,"scheduled_at"?: string | null,"status"?: Database["public"]['Enums']["delivery_status"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string,"delivered_at"?: string | null,"description"?: string | null,"id"?: string,"project_id"?: string,"scheduled_at"?: string | null,"status"?: Database["public"]['Enums']["delivery_status"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "deliveries_created_by_fk"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deliveries_project_fk"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"meeting_change_requests": {
                  Row: {
                    "created_at": string,"id": string,"meeting_id": string,"proposed_changes": NonNullable<Json>,"reason": string | null,"requested_by": string,"reviewed_at": string | null,"reviewed_by": string | null,"status": Database["public"]['Enums']["meeting_change_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"meeting_id": string,"proposed_changes": NonNullable<Json>,"reason"?: string | null,"requested_by": string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["meeting_change_status"]
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"meeting_id"?: string,"proposed_changes"?: NonNullable<Json>,"reason"?: string | null,"requested_by"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["meeting_change_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "meeting_change_requests_meeting_fk"
      columns: ["meeting_id"]
isOneToOne: false
      referencedRelation: "meetings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meeting_change_requests_requested_by_fk"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meeting_change_requests_reviewed_by_fk"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"meetings": {
                  Row: {
                    "created_at": string,"created_by": string,"description": string | null,"duration_minutes": number,"id": string,"meeting_location": string | null,"meeting_mode": string | null,"meeting_url": string | null,"notes": string | null,"project_id": string,"responded_at": string | null,"responded_by": string | null,"scheduled_at": string,"status": Database["public"]['Enums']["meeting_status"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by": string,"description"?: string | null,"duration_minutes": number,"id"?: string,"meeting_location"?: string | null,"meeting_mode"?: string | null,"meeting_url"?: string | null,"notes"?: string | null,"project_id": string,"responded_at"?: string | null,"responded_by"?: string | null,"scheduled_at": string,"status"?: Database["public"]['Enums']["meeting_status"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string,"description"?: string | null,"duration_minutes"?: number,"id"?: string,"meeting_location"?: string | null,"meeting_mode"?: string | null,"meeting_url"?: string | null,"notes"?: string | null,"project_id"?: string,"responded_at"?: string | null,"responded_by"?: string | null,"scheduled_at"?: string,"status"?: Database["public"]['Enums']["meeting_status"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "meetings_created_by_fk"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meetings_project_fk"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meetings_responded_by_fk"
      columns: ["responded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_recipients": {
                  Row: {
                    "created_at": string,"email_attempts": number,"email_claimed_until": string | null,"email_last_error": string | null,"email_next_attempt_at": string,"email_provider_id": string | null,"email_sent_at": string | null,"email_status": string,"id": string,"notification_id": string,"read_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email_attempts"?: number,"email_claimed_until"?: string | null,"email_last_error"?: string | null,"email_next_attempt_at"?: string,"email_provider_id"?: string | null,"email_sent_at"?: string | null,"email_status"?: string,"id"?: string,"notification_id": string,"read_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"email_attempts"?: number,"email_claimed_until"?: string | null,"email_last_error"?: string | null,"email_next_attempt_at"?: string,"email_provider_id"?: string | null,"email_sent_at"?: string | null,"email_status"?: string,"id"?: string,"notification_id"?: string,"read_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_recipients_notification_fk"
      columns: ["notification_id"]
isOneToOne: false
      referencedRelation: "notifications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notification_recipients_user_fk"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"entity_id": string,"entity_type": string,"event_key": string,"event_type": string,"id": string,"metadata": NonNullable<Json>,"project_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"entity_id": string,"entity_type": string,"event_key": string,"event_type": string,"id"?: string,"metadata"?: NonNullable<Json>,"project_id": string
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"entity_id"?: string,"entity_type"?: string,"event_key"?: string,"event_type"?: string,"id"?: string,"metadata"?: NonNullable<Json>,"project_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_actor_fk"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_project_fk"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount": number,"created_at": string,"id": string,"method": string | null,"notes": string | null,"paid_on": string,"project_id": string,"recorded_by": string,"reference": string | null,"status": Database["public"]['Enums']["payment_status"],"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"id"?: string,"method"?: string | null,"notes"?: string | null,"paid_on": string,"project_id": string,"recorded_by": string,"reference"?: string | null,"status"?: Database["public"]['Enums']["payment_status"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"id"?: string,"method"?: string | null,"notes"?: string | null,"paid_on"?: string,"project_id"?: string,"recorded_by"?: string,"reference"?: string | null,"status"?: Database["public"]['Enums']["payment_status"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_project_fk"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_recorded_by_fk"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_updated_by_fk"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "address": string | null,"avatar_url": string | null,"city": string | null,"created_at": string,"email_notifications_enabled": boolean,"email_preferences": NonNullable<Json>,"full_name": string,"id": string,"phone": string | null,"preferred_language": string,"preferred_language_manual": boolean,"role": Database["public"]['Enums']["studio_role"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"avatar_url"?: string | null,"city"?: string | null,"created_at"?: string,"email_notifications_enabled"?: boolean,"email_preferences"?: NonNullable<Json>,"full_name": string,"id": string,"phone"?: string | null,"preferred_language"?: string,"preferred_language_manual"?: boolean,"role"?: Database["public"]['Enums']["studio_role"],"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"avatar_url"?: string | null,"city"?: string | null,"created_at"?: string,"email_notifications_enabled"?: boolean,"email_preferences"?: NonNullable<Json>,"full_name"?: string,"id"?: string,"phone"?: string | null,"preferred_language"?: string,"preferred_language_manual"?: boolean,"role"?: Database["public"]['Enums']["studio_role"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"project_members": {
                  Row: {
                    "assigned_by": string,"created_at": string,"id": string,"is_active": boolean,"project_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_by": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"project_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "assigned_by"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"project_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_members_assigned_by_fk"
      columns: ["assigned_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_members_project_fk"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_members_user_fk"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"project_services": {
                  Row: {
                    "amount": number,"created_at": string,"created_by": string,"description": string | null,"id": string,"name": string,"project_id": string,"status": Database["public"]['Enums']["project_service_status"],"type": Database["public"]['Enums']["project_service_type"],"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"created_by": string,"description"?: string | null,"id"?: string,"name": string,"project_id": string,"status"?: Database["public"]['Enums']["project_service_status"],"type": Database["public"]['Enums']["project_service_type"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"created_by"?: string,"description"?: string | null,"id"?: string,"name"?: string,"project_id"?: string,"status"?: Database["public"]['Enums']["project_service_status"],"type"?: Database["public"]['Enums']["project_service_type"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_services_created_by_fk"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_services_project_fk"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_services_updated_by_fk"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"projects": {
                  Row: {
                    "company_id": string,"created_at": string,"created_by": string,"currency": Database["public"]['Enums']["project_currency"],"description": string | null,"excluded_scope": string | null,"id": string,"included_scope": string | null,"name": string,"service_type": string,"status": Database["public"]['Enums']["project_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"created_by": string,"currency": Database["public"]['Enums']["project_currency"],"description"?: string | null,"excluded_scope"?: string | null,"id"?: string,"included_scope"?: string | null,"name": string,"service_type": string,"status"?: Database["public"]['Enums']["project_status"],"updated_at"?: string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"created_by"?: string,"currency"?: Database["public"]['Enums']["project_currency"],"description"?: string | null,"excluded_scope"?: string | null,"id"?: string,"included_scope"?: string | null,"name"?: string,"service_type"?: string,"status"?: Database["public"]['Enums']["project_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "projects_company_fk"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_created_by_fk"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"tasks": {
                  Row: {
                    "assigned_to": string | null,"created_at": string,"created_by": string,"description": string | null,"id": string,"priority": Database["public"]['Enums']["task_priority"],"project_id": string,"status": Database["public"]['Enums']["task_status"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_to"?: string | null,"created_at"?: string,"created_by": string,"description"?: string | null,"id"?: string,"priority"?: Database["public"]['Enums']["task_priority"],"project_id": string,"status"?: Database["public"]['Enums']["task_status"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "assigned_to"?: string | null,"created_at"?: string,"created_by"?: string,"description"?: string | null,"id"?: string,"priority"?: Database["public"]['Enums']["task_priority"],"project_id"?: string,"status"?: Database["public"]['Enums']["task_status"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_assigned_to_fk"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_created_by_fk"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_project_fk"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"time_entries": {
                  Row: {
                    "created_at": string,"description": string | null,"duration_seconds": number,"ended_at": string | null,"id": string,"resumed_at": string | null,"source": Database["public"]['Enums']["time_entry_source"],"started_at": string | null,"status": Database["public"]['Enums']["time_entry_status"],"task_id": string,"updated_at": string,"user_id": string,"worked_on": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"duration_seconds"?: number,"ended_at"?: string | null,"id"?: string,"resumed_at"?: string | null,"source": Database["public"]['Enums']["time_entry_source"],"started_at"?: string | null,"status": Database["public"]['Enums']["time_entry_status"],"task_id": string,"updated_at"?: string,"user_id": string,"worked_on": string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"duration_seconds"?: number,"ended_at"?: string | null,"id"?: string,"resumed_at"?: string | null,"source"?: Database["public"]['Enums']["time_entry_source"],"started_at"?: string | null,"status"?: Database["public"]['Enums']["time_entry_status"],"task_id"?: string,"updated_at"?: string,"user_id"?: string,"worked_on"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "time_entries_task_fk"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "time_entries_user_fk"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "ds_add_notification_recipients":
{ Args: { "p_notification_id": string }; Returns: number
                           },
"ds_assign_project_admin":
{ Args: { "p_project_id": string,"p_user_id": string }; Returns: string
                           },
"ds_assign_project_member":
{ Args: { "p_project_id": string,"p_user_id": string }; Returns: string
                           },
"ds_assign_task":
{ Args: { "p_assigned_to": string,"p_task_id": string }; Returns: string
                           },
"ds_calculate_project_finances":
{ Args: { "p_project_id": string }; Returns: {
              "active_services": number,"additional_amount": number,"agreed_amount": number,"balance": number,"collection_status": string,"credit_amount": number,"currency": Database["public"]['Enums']["project_currency"],"initial_amount": number,"outstanding_amount": number,"payment_percentage": number,"project_id": string,"received_amount": number,"recorded_payments": number
            }[]
                           },
"ds_can_manage_company_logo":
{ Args: { "p_company_id": string }; Returns: boolean
                           },
"ds_can_read_project_presence":
{ Args: { "p_topic": string }; Returns: boolean
                           },
"ds_can_view_company":
{ Args: { "p_company_id": string }; Returns: boolean
                           },
"ds_can_view_profile":
{ Args: { "p_user_id": string }; Returns: boolean
                           },
"ds_cancel_delivery":
{ Args: { "p_delivery_id": string }; Returns: string
                           },
"ds_cancel_pending_meeting":
{ Args: { "p_meeting_id": string }; Returns: string
                           },
"ds_cancel_project_service":
{ Args: { "p_service_id": string }; Returns: string
                           },
"ds_claim_notification_emails":
{ Args: { "p_limit"?: number }; Returns: {
              "attempt": number,"email": string,"event_type": string,"project_id": string,"recipient_id": string
            }[]
                           },
"ds_create_company":
{ Args: { "p_company_address"?: string,"p_company_city"?: string,"p_company_logo_url"?: string,"p_company_name": string,"p_currency": Database["public"]['Enums']["project_currency"],"p_excluded_scope"?: string,"p_included_scope"?: string,"p_project_description"?: string,"p_project_name": string,"p_service_type": string,"p_status"?: Database["public"]['Enums']["project_status"] }; Returns: Json
                           },
"ds_create_company_with_budget":
{ Args: { "p_company_address"?: string,"p_company_city"?: string,"p_company_logo_url"?: string,"p_company_name": string,"p_currency": Database["public"]['Enums']["project_currency"],"p_excluded_scope"?: string,"p_included_scope"?: string,"p_initial_amount": number,"p_project_description"?: string,"p_project_name": string,"p_service_type": string,"p_status"?: Database["public"]['Enums']["project_status"] }; Returns: Json
                           },
"ds_create_company_with_team":
{ Args: { "p_administrator_ids": (string)[],"p_company_address"?: string,"p_company_city"?: string,"p_company_logo_url"?: string,"p_company_name": string,"p_currency": Database["public"]['Enums']["project_currency"],"p_excluded_scope"?: string,"p_included_scope"?: string,"p_initial_amount": number,"p_project_description"?: string,"p_project_name": string,"p_service_type": string,"p_status"?: Database["public"]['Enums']["project_status"] }; Returns: Json
                           },
"ds_create_delivery":
{ Args: { "p_description"?: string,"p_project_id": string,"p_scheduled_at"?: string,"p_title": string }; Returns: string
                           },
"ds_create_manual_time_entry":
{ Args: { "p_description"?: string,"p_duration_seconds": number,"p_task_id": string,"p_worked_on": string }; Returns: string
                           },
"ds_create_meeting":
{ Args: { "p_description"?: string,"p_duration_minutes": number,"p_meeting_url"?: string,"p_project_id": string,"p_scheduled_at": string,"p_title": string }; Returns: string
                           },
"ds_create_meeting_change":
{ Args: { "p_meeting_id": string,"p_proposed_changes": Json,"p_reason": string }; Returns: string
                           },
"ds_create_meeting_v2":
{ Args: { "p_description"?: string,"p_duration_minutes": number,"p_location"?: string,"p_meeting_url"?: string,"p_mode"?: string,"p_project_id": string,"p_scheduled_at": string,"p_title": string }; Returns: string
                           },
"ds_create_project":
{ Args: { "p_company_id": string,"p_currency": Database["public"]['Enums']["project_currency"],"p_description"?: string,"p_excluded_scope"?: string,"p_included_scope"?: string,"p_name": string,"p_service_type": string,"p_status"?: Database["public"]['Enums']["project_status"] }; Returns: string
                           },
"ds_create_project_service":
{ Args: { "p_amount": number,"p_description"?: string,"p_name": string,"p_project_id": string,"p_type": Database["public"]['Enums']["project_service_type"] }; Returns: string
                           },
"ds_create_project_with_budget":
{ Args: { "p_company_id": string,"p_currency": Database["public"]['Enums']["project_currency"],"p_description"?: string,"p_excluded_scope"?: string,"p_included_scope"?: string,"p_initial_amount": number,"p_name": string,"p_service_type": string,"p_status"?: Database["public"]['Enums']["project_status"] }; Returns: Json
                           },
"ds_create_project_with_team":
{ Args: { "p_administrator_ids": (string)[],"p_company_id": string,"p_currency": Database["public"]['Enums']["project_currency"],"p_description"?: string,"p_excluded_scope"?: string,"p_included_scope"?: string,"p_initial_amount": number,"p_name": string,"p_service_type": string,"p_status"?: Database["public"]['Enums']["project_status"] }; Returns: Json
                           },
"ds_create_task":
{ Args: { "p_assigned_to"?: string,"p_description"?: string,"p_priority"?: Database["public"]['Enums']["task_priority"],"p_project_id": string,"p_status"?: Database["public"]['Enums']["task_status"],"p_title": string }; Returns: string
                           },
"ds_current_role":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["studio_role"]
                           },
"ds_delete_delivery":
{ Args: { "p_delivery_id": string,"p_project_id": string }; Returns: string
                           },
"ds_email_preference_allows":
{ Args: { "p_enabled": boolean,"p_event": string,"p_preferences": Json }; Returns: boolean
                           },
"ds_email_recipient_allowed":
{ Args: { "p_recipient_id": string }; Returns: boolean
                           },
"ds_emit_business_event":
{ Args: { "p_entity_id": string,"p_entity_type": string,"p_event_type": string,"p_metadata"?: Json,"p_project_id": string }; Returns: string
                           },
"ds_emit_notification":
{ Args: { "p_entity_id": string,"p_entity_type": string,"p_event_key": string,"p_event_type": string,"p_metadata"?: Json,"p_project_id": string }; Returns: string
                           },
"ds_finish_notification_email":
{ Args: { "p_attempt": number,"p_error"?: string,"p_provider_id"?: string,"p_recipient_id": string }; Returns: boolean
                           },
"ds_generate_meeting_reminders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"ds_get_active_timer":
{ Args: Record<PropertyKey, never>; Returns: {
              "description": string,"duration_seconds": number,"elapsed_seconds": number,"entry_id": string,"project_id": string,"project_name": string,"resumed_at": string,"started_at": string,"status": Database["public"]['Enums']["time_entry_status"],"task_id": string,"task_title": string,"worked_on": string
            }[]
                           },
"ds_get_meeting_change_requests":
{ Args: { "p_meeting_id": string,"p_status"?: Database["public"]['Enums']["meeting_change_status"] }; Returns: {
              "created_at": string,"meeting_id": string,"proposed_changes": Json,"reason": string,"request_id": string,"requested_by": string,"requester_name": string,"requester_role": Database["public"]['Enums']["studio_role"],"reviewed_at": string,"reviewed_by": string,"reviewer_name": string,"status": Database["public"]['Enums']["meeting_change_status"]
            }[]
                           },
"ds_get_my_deliveries":
{ Args: { "p_from"?: string,"p_overdue_only"?: boolean,"p_status"?: Database["public"]['Enums']["delivery_status"],"p_to"?: string }; Returns: {
              "company_name": string,"delivered_at": string,"delivered_on_time": boolean,"delivery_id": string,"is_overdue": boolean,"project_id": string,"project_name": string,"scheduled_at": string,"status": Database["public"]['Enums']["delivery_status"],"title": string,"updated_at": string
            }[]
                           },
"ds_get_my_finance_summary":
{ Args: Record<PropertyKey, never>; Returns: {
              "additional_amount": number,"agreed_amount": number,"collection_percentage": number,"credit_amount": number,"currency": Database["public"]['Enums']["project_currency"],"initial_amount": number,"net_balance": number,"no_budget_projects": number,"outstanding_amount": number,"overpaid_projects": number,"paid_projects": number,"partially_paid_projects": number,"received_amount": number,"total_projects": number,"unpaid_projects": number
            }[]
                           },
"ds_get_my_meetings":
{ Args: { "p_from"?: string,"p_status"?: Database["public"]['Enums']["meeting_status"],"p_to"?: string }; Returns: {
              "company_name": string,"created_by": string,"creator_role": Database["public"]['Enums']["studio_role"],"duration_minutes": number,"meeting_id": string,"pending_change_id": string,"project_id": string,"project_name": string,"scheduled_at": string,"status": Database["public"]['Enums']["meeting_status"],"title": string,"updated_at": string
            }[]
                           },
"ds_get_my_notifications":
{ Args: { "p_before_created_at"?: string,"p_before_id"?: string,"p_limit"?: number,"p_unread_only"?: boolean }; Returns: {
              "actor_id": string,"actor_name": string,"company_name": string,"created_at": string,"entity_id": string,"entity_type": string,"event_type": string,"is_read": boolean,"metadata": Json,"notification_id": string,"project_id": string,"project_name": string,"read_at": string,"recipient_id": string
            }[]
                           },
"ds_get_my_project_finances":
{ Args: { "p_currency"?: Database["public"]['Enums']["project_currency"] }; Returns: {
              "additional_amount": number,"agreed_amount": number,"balance": number,"collection_status": string,"company_name": string,"credit_amount": number,"currency": Database["public"]['Enums']["project_currency"],"initial_amount": number,"outstanding_amount": number,"payment_percentage": number,"project_id": string,"project_name": string,"received_amount": number
            }[]
                           },
"ds_get_my_time_entries":
{ Args: { "p_from"?: string,"p_project_id"?: string,"p_to"?: string }; Returns: {
              "created_at": string,"description": string,"duration_seconds": number,"ended_at": string,"entry_id": string,"project_id": string,"project_name": string,"source": Database["public"]['Enums']["time_entry_source"],"started_at": string,"task_id": string,"task_title": string,"updated_at": string,"worked_on": string
            }[]
                           },
"ds_get_notification_email_context":
{ Args: { "p_attempt": number,"p_email": string,"p_recipient_id": string }; Returns: Json
                           },
"ds_get_project_deliveries":
{ Args: { "p_from"?: string,"p_overdue_only"?: boolean,"p_project_id": string,"p_status"?: Database["public"]['Enums']["delivery_status"],"p_to"?: string }; Returns: {
              "created_at": string,"created_by": string,"creator_name": string,"delivered_at": string,"delivered_on_time": boolean,"delivery_id": string,"description": string,"is_overdue": boolean,"project_id": string,"scheduled_at": string,"status": Database["public"]['Enums']["delivery_status"],"title": string,"updated_at": string
            }[]
                           },
"ds_get_project_delivery_summary":
{ Args: { "p_project_id": string }; Returns: {
              "cancelled_deliveries": number,"completion_percentage": number,"delivered_deliveries": number,"late_deliveries": number,"on_time_deliveries": number,"overdue_deliveries": number,"pending_deliveries": number,"remaining_deliveries": number,"scheduled_deliveries": number,"total_deliveries": number
            }[]
                           },
"ds_get_project_finance_summary":
{ Args: { "p_project_id": string }; Returns: {
              "active_services": number,"additional_amount": number,"agreed_amount": number,"balance": number,"collection_status": string,"credit_amount": number,"currency": Database["public"]['Enums']["project_currency"],"initial_amount": number,"outstanding_amount": number,"payment_percentage": number,"project_id": string,"received_amount": number,"recorded_payments": number
            }[]
                           },
"ds_get_project_meetings":
{ Args: { "p_from"?: string,"p_project_id": string,"p_status"?: Database["public"]['Enums']["meeting_status"],"p_to"?: string }; Returns: {
              "created_at": string,"created_by": string,"creator_name": string,"creator_role": Database["public"]['Enums']["studio_role"],"description": string,"duration_minutes": number,"meeting_id": string,"meeting_url": string,"notes": string,"pending_change_id": string,"project_id": string,"responded_at": string,"responded_by": string,"responder_name": string,"scheduled_at": string,"status": Database["public"]['Enums']["meeting_status"],"title": string,"updated_at": string
            }[]
                           },
"ds_get_project_meetings_v2":
{ Args: { "p_from"?: string,"p_project_id": string,"p_status"?: Database["public"]['Enums']["meeting_status"],"p_to"?: string }; Returns: {
              "created_at": string,"created_by": string,"creator_name": string,"creator_role": Database["public"]['Enums']["studio_role"],"description": string,"duration_minutes": number,"meeting_id": string,"meeting_location": string,"meeting_mode": string,"meeting_url": string,"notes": string,"pending_change_id": string,"project_id": string,"responded_at": string,"responded_by": string,"responder_name": string,"scheduled_at": string,"status": Database["public"]['Enums']["meeting_status"],"title": string,"updated_at": string
            }[]
                           },
"ds_get_project_members":
{ Args: { "p_project_id": string }; Returns: {
              "assigned_at": string,"avatar_url": string,"full_name": string,"is_active": boolean,"membership_id": string,"project_id": string,"role": Database["public"]['Enums']["studio_role"],"user_id": string
            }[]
                           },
"ds_get_project_notifications":
{ Args: { "p_before_created_at"?: string,"p_before_id"?: string,"p_limit"?: number,"p_project_id": string,"p_unread_only"?: boolean }; Returns: {
              "actor_id": string,"actor_name": string,"company_name": string,"created_at": string,"entity_id": string,"entity_type": string,"event_type": string,"is_read": boolean,"metadata": Json,"notification_id": string,"project_id": string,"project_name": string,"read_at": string,"recipient_id": string
            }[]
                           },
"ds_get_project_payments":
{ Args: { "p_from"?: string,"p_project_id": string,"p_status"?: Database["public"]['Enums']["payment_status"],"p_to"?: string }; Returns: {
              "amount": number,"created_at": string,"currency": Database["public"]['Enums']["project_currency"],"method": string,"notes": string,"paid_on": string,"payment_id": string,"project_id": string,"recorded_by": string,"recorder_name": string,"reference": string,"status": Database["public"]['Enums']["payment_status"],"updated_at": string,"updated_by": string,"updater_name": string
            }[]
                           },
"ds_get_project_progress":
{ Args: { "p_project_id": string }; Returns: {
              "blocked_tasks": number,"completed_tasks": number,"completion_percentage": number,"in_progress_tasks": number,"remaining_tasks": number,"todo_tasks": number,"total_tasks": number
            }[]
                           },
"ds_get_project_services":
{ Args: { "p_project_id": string,"p_status"?: Database["public"]['Enums']["project_service_status"],"p_type"?: Database["public"]['Enums']["project_service_type"] }; Returns: {
              "amount": number,"created_at": string,"created_by": string,"creator_name": string,"currency": Database["public"]['Enums']["project_currency"],"description": string,"name": string,"project_id": string,"service_id": string,"status": Database["public"]['Enums']["project_service_status"],"type": Database["public"]['Enums']["project_service_type"],"updated_at": string,"updated_by": string,"updater_name": string
            }[]
                           },
"ds_get_project_tasks":
{ Args: { "p_assigned_to"?: string,"p_priority"?: Database["public"]['Enums']["task_priority"],"p_project_id": string,"p_status"?: Database["public"]['Enums']["task_status"],"p_unassigned_only"?: boolean }; Returns: {
              "assigned_to": string,"assignee_avatar_url": string,"assignee_is_active": boolean,"assignee_name": string,"created_at": string,"created_by": string,"description": string,"priority": Database["public"]['Enums']["task_priority"],"project_id": string,"status": Database["public"]['Enums']["task_status"],"task_id": string,"title": string,"updated_at": string
            }[]
                           },
"ds_get_project_time_entries":
{ Args: { "p_from"?: string,"p_project_id": string,"p_task_id"?: string,"p_to"?: string,"p_user_id"?: string }; Returns: {
              "created_at": string,"description": string,"duration_seconds": number,"ended_at": string,"entry_id": string,"full_name": string,"source": Database["public"]['Enums']["time_entry_source"],"started_at": string,"task_id": string,"task_title": string,"updated_at": string,"user_id": string,"worked_on": string
            }[]
                           },
"ds_get_project_time_summary":
{ Args: { "p_project_id": string }; Returns: {
              "total_hours": number,"total_seconds": number
            }[]
                           },
"ds_get_read_notifications":
{ Args: { "p_before_created_at"?: string,"p_before_id"?: string,"p_limit"?: number,"p_project_id"?: string }; Returns: {
              "actor_id": string,"actor_name": string,"company_name": string,"created_at": string,"entity_id": string,"entity_type": string,"event_type": string,"is_read": boolean,"metadata": Json,"notification_id": string,"project_id": string,"project_name": string,"read_at": string,"recipient_id": string
            }[]
                           },
"ds_get_task_time_summary":
{ Args: { "p_task_id": string }; Returns: {
              "total_hours": number,"total_seconds": number
            }[]
                           },
"ds_get_unread_notification_count":
{ Args: { "p_project_id"?: string }; Returns: number
                           },
"ds_is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"ds_is_client":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"ds_is_company_admin":
{ Args: { "p_company_id": string }; Returns: boolean
                           },
"ds_is_project_admin":
{ Args: { "p_project_id": string }; Returns: boolean
                           },
"ds_is_project_client":
{ Args: { "p_project_id": string }; Returns: boolean
                           },
"ds_is_project_member":
{ Args: { "p_project_id": string }; Returns: boolean
                           },
"ds_is_verified_user":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"ds_list_project_admin_directory":
{ Args: Record<PropertyKey, never>; Returns: {
              "avatar_url": string,"full_name": string,"id": string
            }[]
                           },
"ds_list_project_creation_admins":
{ Args: Record<PropertyKey, never>; Returns: {
              "full_name": string,"id": string
            }[]
                           },
"ds_lock_delivery_for_admin":
{ Args: { "p_delivery_id": string }; Returns: {
              "created_at": string,
"created_by": string,
"delivered_at": string | null,
"description": string | null,
"id": string,
"project_id": string,
"scheduled_at": string | null,
"status": Database["public"]['Enums']["delivery_status"],
"title": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "deliveries"
        isOneToOne: true
        isSetofReturn: false
      } },
"ds_lock_meeting_change":
{ Args: { "p_request_id": string }; Returns: {
              "created_at": string,
"id": string,
"meeting_id": string,
"proposed_changes": NonNullable<Json>,
"reason": string | null,
"requested_by": string,
"reviewed_at": string | null,
"reviewed_by": string | null,
"status": Database["public"]['Enums']["meeting_change_status"]
            }
                          SetofOptions: {
        from: "*"
        to: "meeting_change_requests"
        isOneToOne: true
        isSetofReturn: false
      } },
"ds_lock_meeting_for_member":
{ Args: { "p_meeting_id": string }; Returns: {
              "created_at": string,
"created_by": string,
"description": string | null,
"duration_minutes": number,
"id": string,
"meeting_location": string | null,
"meeting_mode": string | null,
"meeting_url": string | null,
"notes": string | null,
"project_id": string,
"responded_at": string | null,
"responded_by": string | null,
"scheduled_at": string,
"status": Database["public"]['Enums']["meeting_status"],
"title": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "meetings"
        isOneToOne: true
        isSetofReturn: false
      } },
"ds_lock_own_time_entry":
{ Args: { "p_entry_id": string }; Returns: {
              "created_at": string,
"description": string | null,
"duration_seconds": number,
"ended_at": string | null,
"id": string,
"resumed_at": string | null,
"source": Database["public"]['Enums']["time_entry_source"],
"started_at": string | null,
"status": Database["public"]['Enums']["time_entry_status"],
"task_id": string,
"updated_at": string,
"user_id": string,
"worked_on": string
            }
                          SetofOptions: {
        from: "*"
        to: "time_entries"
        isOneToOne: true
        isSetofReturn: false
      } },
"ds_lock_payment_for_admin":
{ Args: { "p_payment_id": string }; Returns: {
              "amount": number,
"created_at": string,
"id": string,
"method": string | null,
"notes": string | null,
"paid_on": string,
"project_id": string,
"recorded_by": string,
"reference": string | null,
"status": Database["public"]['Enums']["payment_status"],
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "payments"
        isOneToOne: true
        isSetofReturn: false
      } },
"ds_lock_project_for_admin":
{ Args: { "p_project_id": string }; Returns: undefined
                           },
"ds_lock_project_for_member":
{ Args: { "p_project_id": string }; Returns: undefined
                           },
"ds_lock_service_for_admin":
{ Args: { "p_service_id": string }; Returns: {
              "amount": number,
"created_at": string,
"created_by": string,
"description": string | null,
"id": string,
"name": string,
"project_id": string,
"status": Database["public"]['Enums']["project_service_status"],
"type": Database["public"]['Enums']["project_service_type"],
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "project_services"
        isOneToOne: true
        isSetofReturn: false
      } },
"ds_lock_task_for_admin":
{ Args: { "p_task_id": string }; Returns: string
                           },
"ds_mark_all_notifications_read":
{ Args: { "p_project_id"?: string }; Returns: number
                           },
"ds_mark_delivery_delivered":
{ Args: { "p_delivery_id": string }; Returns: string
                           },
"ds_mark_notification_read":
{ Args: { "p_notification_id": string }; Returns: string
                           },
"ds_mark_notification_unread":
{ Args: { "p_notification_id": string }; Returns: string
                           },
"ds_meeting_reminder_current":
{ Args: { "p_meeting_id": string,"p_metadata": Json }; Returns: boolean
                           },
"ds_meeting_reminder_revision":
{ Args: { "p_meeting_id": string }; Returns: {
              "effective_at": string,"revision": string
            }[]
                           },
"ds_notification_email_language":
{ Args: { "p_attempt": number,"p_recipient_id": string }; Returns: string
                           },
"ds_pause_timer":
{ Args: { "p_entry_id": string }; Returns: string
                           },
"ds_project_access_side":
{ Args: { "p_project_id": string }; Returns: Database["public"]['Enums']["studio_role"]
                           },
"ds_query_user_notifications":
{ Args: { "p_before_created_at": string,"p_before_id": string,"p_limit": number,"p_project_id": string,"p_unread_only": boolean }; Returns: {
              "actor_id": string,"actor_name": string,"company_name": string,"created_at": string,"entity_id": string,"entity_type": string,"event_type": string,"is_read": boolean,"metadata": Json,"notification_id": string,"project_id": string,"project_name": string,"read_at": string,"recipient_id": string
            }[]
                           },
"ds_reactivate_project_member":
{ Args: { "p_project_id": string,"p_user_id": string }; Returns: string
                           },
"ds_reactivate_project_service":
{ Args: { "p_service_id": string }; Returns: string
                           },
"ds_record_payment":
{ Args: { "p_amount": number,"p_method"?: string,"p_notes"?: string,"p_paid_on": string,"p_project_id": string,"p_reference"?: string }; Returns: string
                           },
"ds_reopen_delivery":
{ Args: { "p_delivery_id": string,"p_expected_status": Database["public"]['Enums']["delivery_status"],"p_new_status": Database["public"]['Enums']["delivery_status"],"p_project_id": string,"p_scheduled_at"?: string }; Returns: string
                           },
"ds_request_meeting_cancellation":
{ Args: { "p_meeting_id": string,"p_reason"?: string }; Returns: string
                           },
"ds_request_meeting_reschedule":
{ Args: { "p_duration_minutes": number,"p_meeting_id": string,"p_meeting_url": string,"p_reason"?: string,"p_scheduled_at": string }; Returns: string
                           },
"ds_request_meeting_reschedule_v2":
{ Args: { "p_duration_minutes": number,"p_location"?: string,"p_meeting_id": string,"p_meeting_url": string,"p_mode"?: string,"p_reason"?: string,"p_scheduled_at": string }; Returns: string
                           },
"ds_require_meeting_counterpart":
{ Args: { "p_project_id": string,"p_requester_id": string }; Returns: undefined
                           },
"ds_respond_meeting":
{ Args: { "p_approve": boolean,"p_expected_updated_at": string,"p_meeting_id": string }; Returns: string
                           },
"ds_respond_meeting_change":
{ Args: { "p_approve": boolean,"p_request_id": string }; Returns: string
                           },
"ds_restore_payment":
{ Args: { "p_payment_id": string }; Returns: string
                           },
"ds_resume_timer":
{ Args: { "p_entry_id": string }; Returns: string
                           },
"ds_revoke_project_member":
{ Args: { "p_project_id": string,"p_user_id": string }; Returns: string
                           },
"ds_run_notification_automation":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"ds_save_communication_preferences":
{ Args: { "p_enabled": boolean,"p_language": string,"p_manual": boolean,"p_preferences": Json }; Returns: boolean
                           },
"ds_schedule_delivery":
{ Args: { "p_delivery_id": string,"p_scheduled_at": string }; Returns: string
                           },
"ds_should_send_notification_email":
{ Args: { "p_event_type": string,"p_metadata": Json,"p_role": Database["public"]['Enums']["studio_role"] }; Returns: boolean
                           },
"ds_skip_ineligible_notification_emails":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"ds_start_timer":
{ Args: { "p_description"?: string,"p_task_id": string,"p_worked_on"?: string }; Returns: string
                           },
"ds_stop_timer":
{ Args: { "p_entry_id": string }; Returns: string
                           },
"ds_storage_path_owner":
{ Args: { "p_path": string }; Returns: string
                           },
"ds_sync_profile_language":
{ Args: { "p_language": string }; Returns: boolean
                           },
"ds_update_company":
{ Args: { "p_address": string,"p_city": string,"p_company_id": string,"p_logo_url": string,"p_name": string }; Returns: string
                           },
"ds_update_delivery":
{ Args: { "p_delivery_id": string,"p_description": string,"p_title": string }; Returns: string
                           },
"ds_update_meeting_notes":
{ Args: { "p_meeting_id": string,"p_notes": string }; Returns: string
                           },
"ds_update_meeting_outcome":
{ Args: { "p_meeting_id": string,"p_status": Database["public"]['Enums']["meeting_status"] }; Returns: string
                           },
"ds_update_payment":
{ Args: { "p_amount": number,"p_method": string,"p_notes": string,"p_paid_on": string,"p_payment_id": string,"p_reference": string }; Returns: string
                           },
"ds_update_pending_meeting":
{ Args: { "p_description": string,"p_duration_minutes": number,"p_meeting_id": string,"p_meeting_url": string,"p_scheduled_at": string,"p_title": string }; Returns: string
                           },
"ds_update_pending_meeting_v2":
{ Args: { "p_description": string,"p_duration_minutes": number,"p_location": string,"p_meeting_id": string,"p_meeting_url": string,"p_mode": string,"p_scheduled_at": string,"p_title": string }; Returns: string
                           },
"ds_update_project":
{ Args: { "p_currency": Database["public"]['Enums']["project_currency"],"p_description": string,"p_excluded_scope": string,"p_included_scope": string,"p_name": string,"p_project_id": string,"p_service_type": string }; Returns: string
                           },
"ds_update_project_service":
{ Args: { "p_amount": number,"p_description": string,"p_name": string,"p_service_id": string }; Returns: string
                           },
"ds_update_project_status":
{ Args: { "p_project_id": string,"p_status": Database["public"]['Enums']["project_status"] }; Returns: string
                           },
"ds_update_task":
{ Args: { "p_description": string,"p_task_id": string,"p_title": string }; Returns: string
                           },
"ds_update_task_priority":
{ Args: { "p_priority": Database["public"]['Enums']["task_priority"],"p_task_id": string }; Returns: string
                           },
"ds_update_task_status":
{ Args: { "p_status": Database["public"]['Enums']["task_status"],"p_task_id": string }; Returns: string
                           },
"ds_update_time_entry":
{ Args: { "p_description": string,"p_duration_seconds": number,"p_entry_id": string,"p_worked_on": string }; Returns: string
                           },
"ds_validate_financial_amount":
{ Args: { "p_allow_zero": boolean,"p_amount": number }; Returns: undefined
                           },
"ds_validate_meeting_details":
{ Args: { "p_duration_minutes": number,"p_meeting_url": string,"p_scheduled_at": string,"p_title": string }; Returns: undefined
                           },
"ds_validate_meeting_mode":
{ Args: { "p_location": string,"p_mode": string,"p_url": string }; Returns: undefined
                           },
"ds_validate_notification_email":
{ Args: { "p_attempt": number,"p_email": string,"p_recipient_id": string }; Returns: boolean
                           },
"ds_validate_notification_event":
{ Args: { "p_entity_id": string,"p_entity_type": string,"p_event_key": string,"p_event_type": string,"p_metadata": Json,"p_project_id": string }; Returns: undefined
                           },
"ds_validate_task_assignee":
{ Args: { "p_project_id": string,"p_user_id": string }; Returns: undefined
                           },
"ds_void_payment":
{ Args: { "p_payment_id": string }; Returns: string
                           },
"ds_withdraw_meeting_change":
{ Args: { "p_request_id": string }; Returns: string
                           }
          }
          Enums: {
            "delivery_status": "pending"|"scheduled"|"delivered"|"cancelled","meeting_change_status": "pending"|"approved"|"rejected"|"cancelled","meeting_status": "pending"|"confirmed"|"rejected"|"cancelled"|"completed"|"no_show"|"analyzed","payment_status": "recorded"|"voided","project_currency": "CAD"|"COP","project_service_status": "active"|"cancelled","project_service_type": "initial"|"additional","project_status": "lead"|"pending"|"active"|"on_hold"|"completed"|"cancelled","studio_role": "admin"|"client","task_priority": "low"|"medium"|"high"|"urgent","task_status": "todo"|"in_progress"|"blocked"|"done","time_entry_source": "timer"|"manual","time_entry_status": "running"|"paused"|"completed"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "delivery_status": ["pending", "scheduled", "delivered", "cancelled"],"meeting_change_status": ["pending", "approved", "rejected", "cancelled"],"meeting_status": ["pending", "confirmed", "rejected", "cancelled", "completed", "no_show", "analyzed"],"payment_status": ["recorded", "voided"],"project_currency": ["CAD", "COP"],"project_service_status": ["active", "cancelled"],"project_service_type": ["initial", "additional"],"project_status": ["lead", "pending", "active", "on_hold", "completed", "cancelled"],"studio_role": ["admin", "client"],"task_priority": ["low", "medium", "high", "urgent"],"task_status": ["todo", "in_progress", "blocked", "done"],"time_entry_source": ["timer", "manual"],"time_entry_status": ["running", "paused", "completed"]
          }
        }
} as const
