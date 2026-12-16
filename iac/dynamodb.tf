# Same schema as BE/dynamodb/create-tables.sh (used for DynamoDB Local).

resource "aws_dynamodb_table" "users" {
  name                        = "${local.table_prefix}users"
  billing_mode                = "PAY_PER_REQUEST"
  hash_key                    = "id"
  deletion_protection_enabled = true

  attribute {
    name = "id"
    type = "S"
  }
  attribute {
    name = "email"
    type = "S"
  }
  attribute {
    name = "phone"
    type = "S"
  }

  global_secondary_index {
    name            = "email-index"
    projection_type = "ALL"

    key_schema {
      attribute_name = "email"
      key_type       = "HASH"
    }
  }

  global_secondary_index {
    name            = "phone-index"
    projection_type = "KEYS_ONLY"

    key_schema {
      attribute_name = "phone"
      key_type       = "HASH"
    }
  }

  point_in_time_recovery {
    enabled = true
  }

  lifecycle {
    prevent_destroy = true
  }
}

resource "aws_dynamodb_table" "polls" {
  name                        = "${local.table_prefix}polls"
  billing_mode                = "PAY_PER_REQUEST"
  hash_key                    = "id"
  deletion_protection_enabled = true

  attribute {
    name = "id"
    type = "S"
  }

  point_in_time_recovery {
    enabled = true
  }

  lifecycle {
    prevent_destroy = true
  }
}

resource "aws_dynamodb_table" "games" {
  name                        = "${local.table_prefix}games"
  billing_mode                = "PAY_PER_REQUEST"
  hash_key                    = "id"
  deletion_protection_enabled = true

  attribute {
    name = "id"
    type = "S"
  }

  point_in_time_recovery {
    enabled = true
  }

  lifecycle {
    prevent_destroy = true
  }
}

# Group directory: turfs and medical contacts (kind = "turf" | "medical")
resource "aws_dynamodb_table" "directory" {
  name                        = "${local.table_prefix}directory"
  billing_mode                = "PAY_PER_REQUEST"
  hash_key                    = "id"
  deletion_protection_enabled = true

  attribute {
    name = "id"
    type = "S"
  }

  point_in_time_recovery {
    enabled = true
  }

  lifecycle {
    prevent_destroy = true
  }
}

# Man of the Match votes, one per game (anonymous: who voted and the tallies, never who picked whom)
resource "aws_dynamodb_table" "motm" {
  name                        = "${local.table_prefix}motm"
  billing_mode                = "PAY_PER_REQUEST"
  hash_key                    = "gameId"
  deletion_protection_enabled = true

  attribute {
    name = "gameId"
    type = "S"
  }

  # Off on purpose: backups would keep the order in which votes arrived, which could undo the
  # vote's anonymity. Votes only matter for 24 hours, so there is little to lose.
  point_in_time_recovery {
    enabled = false
  }

  lifecycle {
    prevent_destroy = true
  }
}

# Group-wide settings admins change in the app (one item, e.g. the rematch cap)
resource "aws_dynamodb_table" "settings" {
  name                        = "${local.table_prefix}settings"
  billing_mode                = "PAY_PER_REQUEST"
  hash_key                    = "id"
  deletion_protection_enabled = true

  attribute {
    name = "id"
    type = "S"
  }

  point_in_time_recovery {
    enabled = true
  }

  lifecycle {
    prevent_destroy = true
  }
}

# Admin to-dos: rating players and the monthly rating check (turf-details tasks are worked out, not stored)
resource "aws_dynamodb_table" "tasks" {
  name                        = "${local.table_prefix}tasks"
  billing_mode                = "PAY_PER_REQUEST"
  hash_key                    = "id"
  deletion_protection_enabled = true

  attribute {
    name = "id"
    type = "S"
  }

  point_in_time_recovery {
    enabled = true
  }

  lifecycle {
    prevent_destroy = true
  }
}

locals {
  tables = [aws_dynamodb_table.users, aws_dynamodb_table.polls, aws_dynamodb_table.games, aws_dynamodb_table.directory, aws_dynamodb_table.motm, aws_dynamodb_table.settings, aws_dynamodb_table.tasks]
}
