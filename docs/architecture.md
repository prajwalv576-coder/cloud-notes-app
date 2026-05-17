# Cloud Notes AI — Architecture

## AWS Architecture Diagram

```mermaid
graph TB
    User["👤 User Browser"]

    subgraph AWS["☁️ AWS Cloud (Free Tier)"]
        S3["📦 Amazon S3\nStatic Website Hosting\nHTML + CSS + JS"]
        APIGW["🔀 API Gateway\nREST API\n/notes CRUD routes"]
        Lambda["⚡ AWS Lambda\nNode.js 18.x\nCloudNotesHandler"]
        DDB["🗄️ DynamoDB\nOn-Demand Billing\nCloudNotesTable"]
    end

    User -- "1. Loads app" --> S3
    S3 -- "2. Returns frontend" --> User
    User -- "3. API calls (fetch)" --> APIGW
    APIGW -- "4. Proxy request" --> Lambda
    Lambda -- "5. Read/Write" --> DDB
    DDB -- "6. Return data" --> Lambda
    Lambda -- "7. JSON response" --> APIGW
    APIGW -- "8. Response" --> User
```

## Data Flow — Create Note

```
Browser
  │
  │  POST /notes  { title, content, category, priority }
  ▼
API Gateway
  │  Validates HTTP method, forwards to Lambda
  ▼
Lambda Function
  │  1. Parse request body
  │  2. Validate fields
  │  3. Generate UUID noteId
  │  4. Add createdAt/updatedAt timestamps
  │  5. PutItem to DynamoDB
  ▼
DynamoDB
  │  Stores item with all fields
  ▼
Lambda
  │  Returns created note object
  ▼
Browser
   Receives note, updates UI, clears draft
```

## DynamoDB Schema

```
CloudNotesTable
├── noteId (String) ← Partition Key
├── title (String)
├── content (String)
├── category (String) — personal | work | study | ideas | other
├── priority (String) — low | medium | high
├── pinned (Boolean)
├── createdAt (String) — ISO 8601
└── updatedAt (String) — ISO 8601
```

## API Routes

| Method | Path | Lambda Action | Description |
|--------|------|--------------|-------------|
| GET | /notes | ScanCommand | Fetch all notes |
| POST | /notes | PutCommand | Create new note |
| PUT | /notes/{id} | UpdateCommand | Update note fields |
| DELETE | /notes/{id} | DeleteCommand | Delete note |
| OPTIONS | /notes | Mock | CORS preflight |
| OPTIONS | /notes/{id} | Mock | CORS preflight |

## Cost Estimate (Free Tier)

| Service | Free Tier Limit | Usage |
|---------|----------------|-------|
| S3 | 5 GB / 20K GETs | ~1 MB files, <1K users |
| API Gateway | 1M calls/month (12 mo) | ~10K calls/day max |
| Lambda | 1M requests + 400K GB-s | <100ms per call |
| DynamoDB | 25 GB + 25 RCU/WCU | Very low usage |

**Estimated monthly cost: $0.00** (within Free Tier)
