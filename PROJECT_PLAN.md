# Payment Security Lab

## Project Specification & Implementation Plan

**Version:** 1.0
**Project Type:** Educational Web Application
**Purpose:** Demonstrate information security mechanisms in electronic payment systems.

---

## 1. Project Objective

Build an interactive web application that simulates electronic payment transactions and demonstrates how security mechanisms protect transaction data against common attacks.

The application must allow users to:

- Create simulated payment transactions.
- Generate SHA-256 hashes.
- Sign transactions using HMAC-SHA256.
- Simulate transaction tampering.
- Verify transaction integrity.
- Detect replay attacks.
- Observe security events through an interactive dashboard.

All transactions must use fictional data. No real bank integration or real financial transactions are allowed.

## 2. Technology Stack

### Frontend

- React
- TypeScript
- HeroUI
- Tailwind CSS
- Recharts
- Framer Motion

### Backend

- Python
- FastAPI
- SQLite
- hashlib
- hmac

### Testing

- Pytest
- Vitest

## 3. Core Features

### F01 – Dashboard

Display:

- Total transactions.
- Successful transactions.
- Rejected transactions.
- Detected attacks.
- Recent security events.

### F02 – Payment Simulator

Allow users to:

- Enter sender and receiver.
- Enter transaction amount.
- Enter transaction description.
- Create simulated transactions.
- View transaction details.

### F03 – Cryptographic Engine

Implement:

- SHA-256 hashing.
- HMAC-SHA256 signing.
- HMAC verification.
- Canonical transaction serialization.

The HMAC secret key must remain on the backend.

### F04 – Attack Simulator

Implement:

- Transaction Tampering.
- Replay Attack.

Transaction Tampering must allow modification of transaction fields while preserving the original signature.

Replay Attack must attempt to submit an already processed transaction again.

### F05 – Security Center

Display:

- Original transaction data.
- Modified transaction data.
- Original SHA-256 hash.
- Recomputed SHA-256 hash.
- Original HMAC.
- Verification result.
- Explanation of why verification succeeded or failed.

### F06 – Transaction Monitor

Display:

- Transaction ID.
- Sender.
- Receiver.
- Amount.
- Timestamp.
- Security status.
- Transaction status.

### F07 – Attack Visualization

Provide a visual representation of:

```text
Sender → Transaction Channel → Attacker → Receiver
```

Display transaction state changes and verification results.

## 4. Implementation Phases

### Phase 0 – Foundation

- Initialize frontend and backend.
- Configure dependencies.
- Configure SQLite.
- Establish project structure.
- Verify frontend/backend connectivity.

### Phase 1 – UI/UX

- Create application layout.
- Create sidebar navigation.
- Build dashboard.
- Build payment interface.
- Build attack simulator interface.
- Build security center.
- Build transaction history.

### Phase 2 – Payment Engine

- Define transaction models.
- Implement transaction creation.
- Implement transaction storage.
- Implement transaction retrieval.
- Implement input validation.

### Phase 3 – Cryptography Engine

- Implement SHA-256.
- Implement HMAC-SHA256.
- Implement signing.
- Implement verification.
- Add cryptographic unit tests.

### Phase 4 – Attack Simulation

- Implement transaction tampering.
- Implement replay attack.
- Verify modified transactions.
- Reject invalid or duplicate transactions.

### Phase 5 – Visualization

- Display transaction flow.
- Display original and modified data.
- Display hash and HMAC values.
- Display PASS/FAIL results.
- Update transaction monitoring interface.

### Phase 6 – Testing and Finalization

- Test all API endpoints.
- Test cryptographic operations.
- Test attack scenarios.
- Fix frontend/backend integration issues.
- Prepare README and demo instructions.

## 5. Security Requirements

1. Never expose HMAC secret keys to the frontend.
2. Never use hardcoded hash or signature values as actual verification results.
3. Perform all security verification on the backend.
4. Use `hmac.compare_digest()` for signature comparison.
5. Use SHA-256 for hashing and HMAC-SHA256 for message authentication.
6. Implement replay protection using transaction identifiers and nonce tracking.
7. Use deterministic transaction serialization before signing.
8. Never accept transaction status or verification results directly from frontend input.
9. Do not store actual banking credentials, card information or personal financial data.
10. Clearly distinguish educational simulation from production payment security.

## 6. Acceptance Criteria

The project is considered complete when:

- Users can create simulated transactions.
- SHA-256 hashes are calculated correctly.
- HMAC signatures are generated correctly.
- Valid transactions pass verification.
- Modified transaction data fails verification.
- Replayed transactions are rejected.
- Security events are displayed correctly.
- Transaction history persists after page reload.
- Frontend and backend operate correctly together.
- All critical tests pass.
- The project can be started using the README instructions.

## 7. Development Rules for AI Agents

- Work phase by phase.
- Do not implement all phases in a single operation.
- Inspect the existing project before modifying files.
- Follow the established architecture and naming conventions.
- Avoid unnecessary dependencies.
- Do not duplicate existing components or services.
- Keep frontend and backend responsibilities separate.
- Write tests for critical security functionality.
- Do not mark a task complete without testing it.
- Document important architectural decisions.
- Report modified files, test results and known limitations after each phase.

## 8. Final Deliverables

The final project must include:

1. Working React frontend.
2. Working FastAPI backend.
3. SQLite database.
4. Cryptographic verification implementation.
5. Attack simulation module.
6. Interactive security dashboard.
7. Automated tests.
8. README installation and execution guide.
9. Architecture documentation.
10. Demonstration script for the presentation.

---

**Development Priority:**

- **P0:** Payment Simulation + SHA-256 + HMAC + Transaction Tampering + Verification.
- **P1:** Replay Attack + OTP Simulation + Tokenization.

Complete and test P0 before implementing P1.

**Final Goal:** Build a visually appealing, technically correct and easy-to-understand educational security simulator that demonstrates why integrity verification and message authentication are essential in electronic payment systems.
