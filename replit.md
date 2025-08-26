# Tuckshop Financing POS System

## Overview

This is a comprehensive multi-branch Point of Sale (POS) and business management platform designed for small retail businesses (tuckshops) in developing markets. The system features a hierarchical business structure where business owners register their company and can create multiple shop branches with automatic credential generation for branch managers. Each level has distinct functionality: business owners focus on analytics and oversight, while branch staff handle daily operations like sales, inventory, and expenses.

## Business Architecture

### Hierarchical Structure
- **Business Owner**: Registers business and has analytics/oversight dashboard
- **Branches**: Individual shop locations with dedicated login credentials
- **Branch Manager/Cashier**: Daily operations staff with branch-specific access

### Auto-Generated Branch Credentials
When a business owner creates a new branch, the system automatically:
- Generates unique login credentials (username/password)
- Creates a branch manager user account
- Provides one-time display of credentials for secure setup
- Enables branch-level operations and reporting

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript in SPA mode
- **Styling**: TailwindCSS with shadcn/ui component library for consistent mobile-first design
- **State Management**: TanStack Query for server state management and React hooks for local state
- **Routing**: Wouter for lightweight client-side routing
- **Forms**: React Hook Form with Zod validation for type-safe form handling
- **Charts**: Recharts for analytics and revenue visualization

### Backend Architecture
- **Runtime**: Node.js with Express.js framework
- **Language**: TypeScript with ES modules
- **Authentication**: JWT-based authentication with bcrypt password hashing
- **Middleware**: Custom authentication middleware with role-based access control
- **API Design**: RESTful API with structured error handling and request logging

### Database Layer
- **Database**: PostgreSQL with Neon serverless hosting
- **ORM**: Drizzle ORM for type-safe database operations
- **Schema**: Comprehensive schema covering users, shops, transactions, products, loans, and mobile money integrations
- **Migrations**: Drizzle Kit for database schema migrations

### Core Business Logic
- **Risk Assessment Engine**: Automated loan eligibility scoring based on sales patterns, transaction volume, and repayment history
- **Mobile Money Integration**: Service layer for processing mobile money transactions (EcoCash, OneMoney, Airtel Money)
- **Commission System**: Configurable commission rates for airtime/data sales and transaction processing

### Data Models
The system uses PostgreSQL enums and structured tables for:
- **User Management**: Role-based access (admin, shop_owner) with KYC status tracking
- **Shop Operations**: Business registration, status tracking, and credit limit management
- **Transaction Processing**: Multi-type transactions (sales, airtime, data, mobile money) with commission tracking
- **Loan Management**: Complete loan lifecycle from application to repayment with automated scoring
- **Product Inventory**: Basic inventory management with stock tracking

### Security Architecture
- **Authentication**: JWT tokens with 24-hour expiration
- **Authorization**: Role-based middleware protecting admin and shop owner resources
- **Data Validation**: Zod schemas for runtime type checking and input validation
- **Database Security**: Parameterized queries through Drizzle ORM preventing SQL injection

## External Dependencies

### Cloud Infrastructure
- **Neon Database**: Serverless PostgreSQL hosting with automatic scaling
- **Vercel/Replit**: Application hosting platform with integrated development environment

### Frontend Libraries
- **shadcn/ui**: Pre-built accessible UI components with Radix UI primitives
- **TanStack Query**: Server state management with caching and synchronization
- **React Hook Form**: Performance-optimized form handling with minimal re-renders
- **Recharts**: Responsive charting library for analytics dashboards

### Backend Services
- **Mobile Money APIs**: Integration points for EcoCash, OneMoney, Airtel Money, and MTN Mobile Money
- **JWT**: JSON Web Token implementation for stateless authentication
- **bcrypt**: Industry-standard password hashing for security

### Development Tools
- **Vite**: Fast development server with hot module replacement
- **Drizzle Kit**: Database migration and introspection toolkit
- **TypeScript**: Static type checking across the entire application stack
- **ESBuild**: Fast JavaScript bundler for production builds

The system is designed for offline-first operation on mobile devices with automatic synchronization when connectivity is restored, supporting the target market of small tuckshops in areas with intermittent internet access.