# IbE Deklaration Enskild Näringsidkare

## Overview

IbE Deklaration is a web-based tool for automating tax declaration processes for joint business ventures in Sweden where multiple individual business owners (enskilda näringsidkare) collaborate in a shared operation. The application streamlines the workflow from accounting data import to individual tax form generation (NE-bilagor) and SRU file creation for digital submission to the Swedish Tax Agency (Skatteverket).

The system is designed for scenarios where partners agree to run a joint business operation but each participant must file their own individual business tax declaration (NE-bilaga). It minimizes manual work and reduces errors when distributing financial results among partners based on their ownership percentages.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React with TypeScript using Vite as the build tool
- **UI Components**: Shadcn/ui component library built on Radix UI primitives
- **Styling**: Tailwind CSS with custom design tokens and CSS variables for theming
- **State Management**: TanStack Query (React Query) for server state management
- **Routing**: Wouter for client-side routing
- **Form Handling**: React Hook Form with Zod validation

### Backend Architecture
- **Runtime**: Node.js with Express.js framework
- **Language**: TypeScript with ESM modules
- **Data Layer**: Drizzle ORM with PostgreSQL database
- **File Processing**: Custom SIE (Swedish accounting format) parser
- **Session Management**: Express sessions with PostgreSQL store

### Core Business Logic
- **SIE Parser**: Handles SIE4 format accounting files to extract account balances
- **Tax Calculator**: Distributes income/expenses among co-owners based on ownership percentages
- **Interest Allocation Calculator**: Computes capital base and interest deductions
- **SRU Generator**: Creates Swedish tax authority compliant SRU files

### Data Storage Design
- **Projects**: Main container for tax year and co-owner data
- **Co-owners**: Individual business partners with personal numbers and ownership percentages
- **SIE Files**: Uploaded accounting data with parsed account information
- **Adjustment Entries**: Manual corrections to accounting data (virtual "bokslutverifikat")
- **Processing Results**: Calculated tax forms and allocations per co-owner
- **SRU Mappings**: Configuration for mapping accounts to Swedish tax form fields
- **Tax Rates**: Yearly tax rates for calculations (state loan rate, self-employment tax)

### Application Modules
1. **Co-owner Management**: Add/edit owners with ownership percentage validation (must sum to 100%)
2. **SIE Import**: Upload and parse Swedish accounting files
3. **Adjustments**: Create virtual adjustment entries to modify account balances
4. **Processing**: Calculate and distribute results among co-owners
5. **Review**: Preview individual tax forms before export
6. **SRU Export**: Generate compliant files for tax authority submission
7. **Configuration**: Manage SRU mappings and tax rates

### Development Environment
- **Memory Storage**: In-development storage implementation (production will use PostgreSQL)
- **Hot Reload**: Vite development server with HMR
- **Error Handling**: Custom error overlay and logging middleware

## External Dependencies

### Database
- **PostgreSQL**: Primary database with Neon serverless hosting
- **Drizzle Kit**: Database migrations and schema management

### UI Framework
- **Radix UI**: Accessible component primitives for complex UI patterns
- **Tailwind CSS**: Utility-first CSS framework
- **Lucide React**: Icon library

### File Processing
- **Multer**: File upload handling for SIE files
- **Custom SIE Parser**: Swedish accounting format (SIE4) processing (.se files)

### Development Tools
- **TSX**: TypeScript execution for development
- **ESBuild**: Production bundling
- **PostCSS**: CSS processing with Autoprefixer

### Swedish Tax System Integration
- **SRU Format**: Swedish tax authority's digital submission format
- **NE Forms**: Individual tax declaration forms for business income
- **Tax Rate APIs**: External rates for interest allocation and self-employment tax calculations