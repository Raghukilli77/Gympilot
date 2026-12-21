# 🏋️ GymPilot

A modern gym management system for tracking members, memberships, payments, expiry dates, WhatsApp reminders, and AI-assisted operations.

**Live Demo:** https://gympilotx.vercel.app/

## Overview

GymPilot helps gym owners manage day-to-day operations from one dashboard. It replaces notebooks and spreadsheets with centralized member records, payment history, membership renewals, and automated WhatsApp reminders.

## Features

### Member Management

- Add, edit, search, view, and delete members
- Track joining date and membership expiry date
- Check active, expiring, and expired memberships

### Dashboard

- View total, active, expiring, and expired members
- Quickly access member and payment actions

### Payment Management

- Record complete or partial payments
- Track payment history and payment dates
- Store plan details with each payment
- Support initial payments and separate payment workflows

### Membership Renewal

- Extend memberships when recording payments
- Automatically calculate renewed expiry dates
- Handle renewals for expired memberships

### WhatsApp Reminders

- Identify memberships approaching expiry
- Send WhatsApp reminders
- Track sent reminders to avoid repeated notifications
- Use WAHA for WhatsApp automation

### PilotAI Chatbot

- Reset chat history to start a new conversation
- View a responsive chatbot experience across the dashboard

### Authentication and Security

- User signup and login with Supabase Authentication
- PostgreSQL Row Level Security for gym-owner data isolation
- User-specific data access

### Realtime Updates

- Supabase Realtime integration keeps database changes synchronized

## Technology Stack

- **Frontend:** HTML5, CSS3, JavaScript
- **Backend:** Supabase, PostgreSQL
- **Authentication:** Supabase Auth
- **Security:** PostgreSQL Row Level Security
- **Automation:** WAHA, WhatsApp
- **Deployment:** Vercel, Supabase, Render

## System Architecture

```text
Gym Owner
    |
    v
GymPilot Web Application
    |
    v
Supabase Authentication
    |
    v
PostgreSQL Database
    |
    v
Row Level Security
```

## Getting Started

1. Open the live demo at https://gympilotx.vercel.app/
2. Create an account or log in.
3. Add gym members and membership plans.
4. Record payments and monitor membership expiry dates.
5. Use WhatsApp reminders to contact members.
