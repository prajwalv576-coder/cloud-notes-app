/**
 * index.js — AWS Lambda Handler for Cloud Notes API
 * ────────────────────────────────────────────────────
 * Single Lambda function handles all REST routes via
 * API Gateway proxy integration.
 *
 * Routes:
 *   GET    /notes          → List all notes
 *   POST   /notes          → Create a new note
 *   PUT    /notes/{id}     → Update a note
 *   DELETE /notes/{id}     → Delete a note
 *
 * Runtime: Node.js 18.x
 * Database: AWS DynamoDB
 */

const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const {
  DynamoDBDocumentClient,
  ScanCommand,
  PutCommand,
  UpdateCommand,
  DeleteCommand,
  GetCommand
} = require("@aws-sdk/lib-dynamodb");
const { v4: uuidv4 } = require("uuid");

// ── DynamoDB Client Setup ──────────────────────────────────────────────
// The SDK automatically uses the Lambda IAM role for authentication
const client = new DynamoDBClient({ region: process.env.AWS_REGION || "us-east-1" });
const docClient = DynamoDBDocumentClient.from(client);

// DynamoDB table name — set this as a Lambda environment variable
const TABLE_NAME = process.env.TABLE_NAME || "CloudNotesTable";

// ── CORS Headers ───────────────────────────────────────────────────────
// Required for browser requests from S3-hosted frontend
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",          // Restrict to your S3 URL in production
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
  "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
  "Content-Type": "application/json"
};

// ── Response Helper ────────────────────────────────────────────────────

/**
 * Builds a properly formatted API Gateway response.
 * @param {number} statusCode - HTTP status code
 * @param {object} body - Response data (will be JSON stringified)
 * @returns {object} API Gateway proxy response
 */
function response(statusCode, body) {
  return {
    statusCode,
    headers: CORS_HEADERS,
    body: JSON.stringify(body)
  };
}

// ── Input Validation ───────────────────────────────────────────────────

/**
 * Validates required fields when creating/updating a note.
 * Returns an error message string, or null if valid.
 * @param {object} data - Parsed request body
 * @param {boolean} isCreate - true for POST, false for PUT
 */
function validateNoteInput(data, isCreate = true) {
  if (isCreate) {
    if (!data.title && !data.content) {
      return "At least a title or content is required.";
    }
  }
  if (data.title && data.title.length > 100) {
    return "Title must be 100 characters or less.";
  }
  if (data.content && data.content.length > 5000) {
    return "Content must be 5000 characters or less.";
  }
  const validCategories = ["personal", "work", "study", "ideas", "other"];
  if (data.category && !validCategories.includes(data.category)) {
    return `Invalid category. Must be one of: ${validCategories.join(", ")}`;
  }
  const validPriorities = ["low", "medium", "high"];
  if (data.priority && !validPriorities.includes(data.priority)) {
    return `Invalid priority. Must be one of: ${validPriorities.join(", ")}`;
  }
  return null; // All good
}

// ── Route Handlers ─────────────────────────────────────────────────────

/**
 * GET /notes — Fetch all notes for the current user.
 * For this demo, fetches all items. In production,
 * add a userId filter using a GSI after adding Cognito auth.
 */
async function getNotes() {
  const command = new ScanCommand({
    TableName: TABLE_NAME,
    // Uncomment for pagination in production:
    // Limit: 100
  });

  const result = await docClient.send(command);

  // Sort by pinned first, then by updatedAt descending
  const notes = (result.Items || []).sort((a, b) => {
    if (a.pinned && !b.pinned) return -1;
    if (!a.pinned && b.pinned) return 1;
    return new Date(b.updatedAt) - new Date(a.updatedAt);
  });

  return response(200, notes);
}

/**
 * POST /notes — Create a new note.
 * Body: { title, content, category, priority, pinned }
 */
async function createNote(body) {
  // Validate input
  const validationError = validateNoteInput(body, true);
  if (validationError) {
    return response(400, { message: validationError });
  }

  const now = new Date().toISOString();

  // Build the new note item following our DynamoDB schema
  const newNote = {
    noteId: uuidv4(),                    // Unique primary key
    title: (body.title || "").trim(),
    content: body.content || "",
    category: body.category || "other",
    priority: body.priority || "low",
    pinned: body.pinned === true,
    createdAt: now,
    updatedAt: now
  };

  const command = new PutCommand({
    TableName: TABLE_NAME,
    Item: newNote
  });

  await docClient.send(command);

  return response(201, newNote);
}

/**
 * PUT /notes/{id} — Update an existing note.
 * Body: any subset of { title, content, category, priority, pinned }
 */
async function updateNote(noteId, body) {
  if (!noteId) {
    return response(400, { message: "noteId is required in the URL path." });
  }

  // Validate the fields being updated
  const validationError = validateNoteInput(body, false);
  if (validationError) {
    return response(400, { message: validationError });
  }

  const now = new Date().toISOString();

  // Build a dynamic UpdateExpression only for fields that were provided
  // This prevents accidentally overwriting fields not included in the request
  const updateParts = [];
  const expressionAttributeNames = {};
  const expressionAttributeValues = { ":updatedAt": now };

  const updatableFields = ["title", "content", "category", "priority", "pinned"];
  updatableFields.forEach(field => {
    if (body[field] !== undefined) {
      updateParts.push(`#${field} = :${field}`);
      expressionAttributeNames[`#${field}`] = field;
      expressionAttributeValues[`:${field}`] = body[field];
    }
  });

  if (updateParts.length === 0) {
    return response(400, { message: "No valid fields provided for update." });
  }

  // Always update the updatedAt timestamp
  updateParts.push("#updatedAt = :updatedAt");
  expressionAttributeNames["#updatedAt"] = "updatedAt";

  const command = new UpdateCommand({
    TableName: TABLE_NAME,
    Key: { noteId },
    UpdateExpression: "SET " + updateParts.join(", "),
    ExpressionAttributeNames: expressionAttributeNames,
    ExpressionAttributeValues: expressionAttributeValues,
    ConditionExpression: "attribute_exists(noteId)", // Ensures note exists
    ReturnValues: "ALL_NEW"
  });

  const result = await docClient.send(command);
  return response(200, result.Attributes);
}

/**
 * DELETE /notes/{id} — Permanently delete a note.
 */
async function deleteNote(noteId) {
  if (!noteId) {
    return response(400, { message: "noteId is required in the URL path." });
  }

  const command = new DeleteCommand({
    TableName: TABLE_NAME,
    Key: { noteId },
    ConditionExpression: "attribute_exists(noteId)" // Ensures note exists
  });

  await docClient.send(command);
  return response(200, { message: "Note deleted successfully.", noteId });
}

// ── Main Lambda Handler ────────────────────────────────────────────────

/**
 * Lambda entry point. API Gateway calls this with every request.
 * @param {object} event - API Gateway proxy event
 * @returns {object} API Gateway proxy response
 */
exports.handler = async (event) => {
  console.log("Incoming request:", JSON.stringify({
    method: event.httpMethod,
    path: event.path,
    pathParams: event.pathParameters
  }));

  // Handle CORS preflight requests (browser sends OPTIONS before actual request)
  if (event.httpMethod === "OPTIONS") {
    return response(200, { message: "CORS OK" });
  }

  try {
    const method = event.httpMethod;
    const noteId = event.pathParameters?.id || null;

    // Parse request body (API Gateway sends it as a JSON string)
    let body = {};
    if (event.body) {
      try {
        body = JSON.parse(event.body);
      } catch {
        return response(400, { message: "Invalid JSON in request body." });
      }
    }

    // Route to the appropriate handler based on HTTP method and path
    switch (method) {
      case "GET":
        return await getNotes();

      case "POST":
        return await createNote(body);

      case "PUT":
        return await updateNote(noteId, body);

      case "DELETE":
        return await deleteNote(noteId);

      default:
        return response(405, { message: `Method ${method} not allowed.` });
    }

  } catch (error) {
    console.error("Lambda error:", error);

    // Handle DynamoDB "ConditionalCheckFailedException" (note not found)
    if (error.name === "ConditionalCheckFailedException") {
      return response(404, { message: "Note not found." });
    }

    // Generic server error
    return response(500, {
      message: "Internal server error. Please try again.",
      // Only expose error details in development:
      ...(process.env.NODE_ENV === "development" && { error: error.message })
    });
  }
};
