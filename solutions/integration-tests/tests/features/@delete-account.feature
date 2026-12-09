Feature: Delete account

  # Should fail because of known accessibility issues
  @failMobile
  Scenario: Successfully delete account
    Given I go to the journey initiator
    And I use a unique user
    And I begin a "account-delete" journey    
    Then the page title is prefixed with "You’ll need to permanently delete your GOV.UK One Login"
    And the page looks as expected
    And the page meets our accessibility standards
  
    Given I click the "Start" button    
    Then the page title is prefixed with "Enter the code sent to your email address"
    And the page contains my email address
    And the page looks as expected
    And the page meets our accessibility standards
    And I receive an email containing an OTP

    Given I click the "Back" link
    Then the page title is prefixed with "You’ll need to permanently delete your GOV.UK One Login"
  
    Given I click the "Start" button    
    Then the page title is prefixed with "Enter the code sent to your email address"

    Given I click the "Problems with the code?" element
    Then I click the "send the code again" link    
    Then the page title is prefixed with "Get security code"
    And the page looks as expected
    And the page meets our accessibility standards
  
    Given I click the "Get security code" button
    Then the page title is prefixed with "Enter the code sent to your email address"
    And I receive an email containing an OTP

    Given I click the "Problems with the code?" element
    Then I click the "send the code again" link
    Then the page title is prefixed with "Get security code"

    Given I click the "Back" link
    Then the page title is prefixed with "Enter the code sent to your email address"

    Given I enter the correct verification code
    And I click the "Continue" button    
    Then the page title is prefixed with "Enter your password"
    And the page looks as expected
    And the page meets our accessibility standards
  
    Given I enter my password
    And I click the "Continue" button    
    Then the page title is prefixed with "Delete your GOV.UK One Login"
    And the page looks as expected
    And the page meets our accessibility standards
  
    Given I click the "Delete your GOV.UK One Login" button
    Then the page contains the text "Client callback"
    And the journey outcome matches the object:
    """
    {
      "actions": [{
        "action": "landing",
        "success": true
      }, {
        "action": "email-otp",
        "success": true
      }, {
        "action": "landing",
        "success": true
      }, {
        "action": "verify-password",
        "success": true
      }, {
        "action": "confirm-delete",
        "success": true
      }],
      "scope": "account-delete",
      "success": true
    }    
    """

  # Should fail because of known accessibility issues
  @failMobile
  Scenario: Empty email code field
    Given I go to the journey initiator
    And I begin a "account-delete" journey    
    Then the page title is prefixed with "You’ll need to permanently delete your GOV.UK One Login"
  
    Given I click the "Start" button    
    Then the page title is prefixed with "Enter the code sent to your email address"

    Given I click the "Continue" button    
    Then the page title is prefixed with "Error - Enter the code sent to your email address"
    And the page contains the form error "Enter the code"
    And the page looks as expected
    And the page meets our accessibility standards

  # Should fail because of known accessibility issues
  @failMobile
  Scenario: Email code too short
    Given I go to the journey initiator
    And I begin a "account-delete" journey    
    Then the page title is prefixed with "You’ll need to permanently delete your GOV.UK One Login"
  
    Given I click the "Start" button    
    Then the page title is prefixed with "Enter the code sent to your email address"

    Given I enter an email code which is too short
    And I click the "Continue" button    
    Then the page title is prefixed with "Error - Enter the code sent to your email address"
    And the page contains the form error "Enter the code using only 6 digits"
    And the page looks as expected
    And the page meets our accessibility standards  

  # Should fail because of known accessibility issues
  @failMobile
  Scenario: Email code not all digits
    Given I go to the journey initiator
    And I begin a "account-delete" journey    
    Then the page title is prefixed with "You’ll need to permanently delete your GOV.UK One Login"
  
    Given I click the "Start" button    
    Then the page title is prefixed with "Enter the code sent to your email address"

    Given I enter an email code which is not all digits
    And I click the "Continue" button    
    Then the page title is prefixed with "Error - Enter the code sent to your email address"
    And the page contains the form error "Enter the code using only 6 digits"
    And the page looks as expected
    And the page meets our accessibility standards   
    
  # Should fail because of known accessibility issues
  @failMobile
  Scenario: Email code too long
    Given I go to the journey initiator
    And I begin a "account-delete" journey    
    Then the page title is prefixed with "You’ll need to permanently delete your GOV.UK One Login"
  
    Given I click the "Start" button    
    Then the page title is prefixed with "Enter the code sent to your email address"

    Given I enter an email code which is too long
    And I click the "Continue" button    
    Then the page title is prefixed with "Error - Enter the code sent to your email address"
    And the page contains the form error "Enter the code using only 6 digits"
    And the page looks as expected
    And the page meets our accessibility standards      

  # Should fail because of known accessibility issues
  @failMobile
  Scenario: Incorrect email code
    Given I go to the journey initiator
    And I select the option beginning with "Incorrect OTP" in the "Check OTP" select    
    And I begin a "account-delete" journey    
    Then the page title is prefixed with "You’ll need to permanently delete your GOV.UK One Login"
  
    Given I click the "Start" button    
    Then the page title is prefixed with "Enter the code sent to your email address"

    Given I enter an incorrect verification code
    And I click the "Continue" button    
    Then the page title is prefixed with "Error - Enter the code sent to your email address"
    And the page contains the form error "The code you entered is not correct, or may have expired, try entering it again or request a new code"
    And the page looks as expected
    And the page meets our accessibility standards               

  # Should fail because of known accessibility issues
  @failMobile
  Scenario: Empty password field
    Given I go to the journey initiator
    And I begin a "account-delete" journey    
    Then the page title is prefixed with "You’ll need to permanently delete your GOV.UK One Login"
  
    Given I click the "Start" button    
    Then the page title is prefixed with "Enter the code sent to your email address"

    Given I enter the correct verification code
    And I click the "Continue" button    
    Then the page title is prefixed with "Enter your password"

    Given I click the "Continue" button    
    Then the page title is prefixed with "Error - Enter your password"
    And the page contains the form error "Enter your password"
    And the page looks as expected
    And the page meets our accessibility standards

  # Should fail because of known accessibility issues
  @failMobile
  Scenario: Incorrect password
    Given I go to the journey initiator
    And I select the option beginning with "Incorrect password" in the "Check password" select    
    And I begin a "account-delete" journey    
    Then the page title is prefixed with "You’ll need to permanently delete your GOV.UK One Login"
  
    Given I click the "Start" button    
    Then the page title is prefixed with "Enter the code sent to your email address"

    Given I enter the correct verification code
    And I click the "Continue" button    
    Then the page title is prefixed with "Enter your password"

    Given I enter an incorrect password
    And I click the "Continue" button    
    Then the page title is prefixed with "Error - Enter your password"
    And the page contains the form error "Enter the correct password"
    And the page looks as expected
    And the page meets our accessibility standards

  Scenario: Click the cancel link on the first page of the journey
    Given I go to the journey initiator
    And I begin a "account-delete" journey    
    Then the page title is prefixed with "You’ll need to permanently delete your GOV.UK One Login"

    Given I click the "Go back and try entering a security code again" link
    Then the page contains the text "Client callback"
    And the journey outcome matches the object:
    """
    {
      "actions": [{
        "action": "landing",
        "details": {
          "error": {
            "code": 1003,
            "description": "UserBackedOutOfJourney"
          }      
        },        
        "success": false
      }],
      "email": "testuser@test.null.local",
      "scope": "account-delete",
      "sub": "urn:fdc:gov.uk:default",
      "success": false
    }    
    """

  Scenario: Click the cancel button on the last page of the journey
    Given I go to the journey initiator
    And I begin a "account-delete" journey    
    Then the page title is prefixed with "You’ll need to permanently delete your GOV.UK One Login"
  
    Given I click the "Start" button    
    Then the page title is prefixed with "Enter the code sent to your email address"

    Given I enter the correct verification code
    And I click the "Continue" button    
    Then the page title is prefixed with "Enter your password"
  
    Given I enter my password
    And I click the "Continue" button    
    Then the page title is prefixed with "Delete your GOV.UK One Login"
  
    Given I click the "Cancel and try signing in again" button    
    Then the page contains the text "Client callback"
    And the journey outcome matches the object:
    """
    {
      "actions": [{
        "action": "landing",
        "success": true
      }, {
        "action": "email-otp",
        "success": true
      }, {
        "action": "verify-password",
        "success": true
      }, {
        "action": "confirm-delete",
        "details": {
          "error": {
            "code": 1002,
            "description": "UserAbortedJourney"
          }      
        },        
        "success": false
      }],
      "email": "testuser@test.null.local",
      "scope": "account-delete",
      "sub": "urn:fdc:gov.uk:default",
      "success": false
    }    
    """
    
  # Should fail because of known accessibility issues
  @failMobile
  Scenario: Email code requested too many times (start of journey)
    Given I go to the journey initiator
    And I select the option beginning with "Locked out - too many OTPs requested" in the "Get lockouts" select
    And I begin a "account-delete" journey
    Then the page title is prefixed with "You asked to resend the security code too many times"    
    And the page looks as expected
    And the page meets our accessibility standards

    Given I click the "try signing in again" link
    Then the page contains the text "Client callback"
    And the journey outcome matches the object:
    """
    {
      "actions": [{
        "action": "landing",
        "details": {
          "error": {
            "code": 1002,
            "description": "UserAbortedJourney"
          }      
        },        
        "success": false
      }],
      "email": "testuser@test.null.local",
      "scope": "account-delete",
      "sub": "urn:fdc:gov.uk:default",
      "success": false
    }    
    """

  Scenario: Email code requested too many times (in journey)
    Given I go to the journey initiator
    And I select the option beginning with "Too many OTPs requested" in the "Generate OTP" select
    And I begin a "account-delete" journey    
    Then the page title is prefixed with "You’ll need to permanently delete your GOV.UK One Login"
  
    Given I click the "Start" button
    # This is not what the user will actually see in this scenario.
    # They will see the "You asked to resend the security code too many times" page.
    # In reality the following occurs: user clicks "Start" to request an OTP,
    # OTP generation endpoint responds indicating that they are locked out,
    # they are redirected to the lockout page which checks that the correct
    # type of lockout exists, it does and so they are shown the page.
    # In the stubbed scenario the following occurs: user clicks "Start" to request an OTP,
    # OTP generation endpoint responds indicating that they are locked out,
    # they are redirected to the lockout page which checks that the correct
    # type of lockout exists, it doesn't because the stub endpoint for getting lockouts
    # returns no lockouts, therefore the user is sent back into the journey.
    # The fact that the user is redirected back to the same state of journey, rather than
    # the next state of the journey is proof that this is working as expected.
    Then the page title is prefixed with "You’ll need to permanently delete your GOV.UK One Login"

  # Should fail because of known accessibility issues
  @failMobile
  Scenario: Too many email codes entered (start of journey)
    Given I go to the journey initiator
    And I select the option beginning with "Locked out - too many incorrect OTPs entered" in the "Get lockouts" select
    And I begin a "account-delete" journey
    Then the page title is prefixed with "You entered the wrong security code too many times"    
    And the page looks as expected
    And the page meets our accessibility standards

    Given I click the "try signing in again" link
    Then the page contains the text "Client callback"
    And the journey outcome matches the object:
    """
    {
      "actions": [{
        "action": "landing",
        "details": {
          "error": {
            "code": 1002,
            "description": "UserAbortedJourney"
          }      
        },        
        "success": false
      }],
      "email": "testuser@test.null.local",
      "scope": "account-delete",
      "sub": "urn:fdc:gov.uk:default",
      "success": false
    }    
    """

  Scenario: Too many email codes entered (in journey)
    Given I go to the journey initiator
    And I select the option beginning with "Too many incorrect OTPs entered" in the "Check OTP" select
    And I begin a "account-delete" journey    
    Then the page title is prefixed with "You’ll need to permanently delete your GOV.UK One Login"
  
    Given I click the "Start" button    
    Then the page title is prefixed with "Enter the code sent to your email address"

    Given I enter an incorrect verification code
    And I click the "Continue" button
    # This is not what the user will actually see in this scenario.
    # They will see the "You entered the wrong security code too many times" page.
    # In reality the following occurs: user clicks "Start" to request an OTP,
    # user enters an OTP,
    # OTP check endpoint responds indicating that they are locked out,
    # they are redirected to the lockout page which checks that the correct
    # type of lockout exists, it does and so they are shown the page.
    # In the stubbed scenario the following occurs: user clicks "Start" to request an OTP,
    # user enters an OTP,
    # OTP check endpoint responds indicating that they are locked out,
    # they are redirected to the lockout page which checks that the correct
    # type of lockout exists, it doesn't because the stub endpoint for getting lockouts
    # returns no lockouts, therefore the user is sent back into the journey.
    # The fact that the user is redirected back to the same state of journey, rather than
    # the next state of the journey is proof that this is working as expected.
    Then the page title is prefixed with "You’ll need to permanently delete your GOV.UK One Login"

  # Should fail because of known accessibility issues
  @failMobile
  Scenario: Too many passwords entered (start of journey)
    Given I go to the journey initiator
    And I select the option beginning with "Locked out - too many incorrect passwords entered" in the "Get lockouts" select
    And I begin a "account-delete" journey
    Then the page title is prefixed with "You entered the wrong password too many times"    
    And the page looks as expected
    And the page meets our accessibility standards

    Given I click the "try signing in again" link
    Then the page contains the text "Client callback"
    And the journey outcome matches the object:
    """
    {
      "actions": [{
        "action": "landing",
        "details": {
          "error": {
            "code": 1002,
            "description": "UserAbortedJourney"
          }      
        },        
        "success": false
      }],
      "email": "testuser@test.null.local",
      "scope": "account-delete",
      "sub": "urn:fdc:gov.uk:default",
      "success": false
    }    
    """

  Scenario: Too many passwords entered (in journey)
    Given I go to the journey initiator
    And I select the option beginning with "Too many incorrect passwords entered" in the "Check password" select
    And I begin a "account-delete" journey    
    Then the page title is prefixed with "You’ll need to permanently delete your GOV.UK One Login"
  
    Given I click the "Start" button    
    Then the page title is prefixed with "Enter the code sent to your email address"

    Given I enter the correct verification code
    And I click the "Continue" button    
    Then the page title is prefixed with "Enter your password"
  
    Given I enter an incorrect password
    And I click the "Continue" button    
    # This is not what the user will actually see in this scenario.
    # They will see the "You entered the wrong password too many times" page.
    # In reality the following occurs: user clicks "Start" to request an OTP,
    # user enters an OTP, user enters a password,    
    # password check endpoint responds indicating that they are locked out,
    # they are redirected to the lockout page which checks that the correct
    # type of lockout exists, it does and so they are shown the page.
    # In the stubbed scenario the following occurs: user clicks "Start" to request an OTP,
    # user enters an OTP, user enters a password,      
    # password check endpoint responds indicating that they are locked out,
    # they are redirected to the lockout page which checks that the correct
    # type of lockout exists, it doesn't because the stub endpoint for getting lockouts
    # returns no lockouts, therefore the user is sent back into the journey.
    # The fact that the user is redirected back to the same state of journey, rather than
    # the next state of the journey is proof that this is working as expected.
    Then the page title is prefixed with "Enter your password"

  Scenario: Interventions on account (blocked)
    Given I go to the journey initiator
    And I select the option beginning with "Blocked" in the "Get user account intervention status" select
    And I begin a "account-delete" journey    
    Then the page title is prefixed with "You’ll need to permanently delete your GOV.UK One Login"
  
    Given I click the "Start" button    
    Then the page title is prefixed with "Enter the code sent to your email address"

    Given I enter the correct verification code
    And I click the "Continue" button    
    Then the page title is prefixed with "Enter your password"
  
    Given I enter my password
    And I click the "Continue" button
    Then the page title is prefixed with "Delete your GOV.UK One Login"
  
    Given I click the "Delete your GOV.UK One Login" button
    Then the page contains the text "Client callback"
    And the journey outcome matches the object:
    """
    {
      "actions": [{
        "action": "landing",
        "success": true
      }, {
        "action": "email-otp",
        "success": true
      }, {
        "action": "verify-password",
        "success": true
      }, {
        "action": "confirm-delete",
        "details": {
          "accountInterventionsStatus": {
            "state": {
              "blocked": true,
              "suspended": false,
              "resetPassword": false,
              "reproveIdentity": false              
            }
          },      
          "error": {
            "code": 1004,
            "description": "AccountHasInterventions"
          }      
        },        
        "success": false
      }],
      "email": "testuser@test.null.local",
      "scope": "account-delete",
      "sub": "urn:fdc:gov.uk:default",
      "success": false
    }    
    """    

  Scenario: Interventions on account (suspended)
    Given I go to the journey initiator
    And I select the option beginning with "Suspended, no user actions required" in the "Get user account intervention status" select
    And I begin a "account-delete" journey    
    Then the page title is prefixed with "You’ll need to permanently delete your GOV.UK One Login"
  
    Given I click the "Start" button    
    Then the page title is prefixed with "Enter the code sent to your email address"

    Given I enter the correct verification code
    And I click the "Continue" button    
    Then the page title is prefixed with "Enter your password"
  
    Given I enter my password
    And I click the "Continue" button
    Then the page title is prefixed with "Delete your GOV.UK One Login"
  
    Given I click the "Delete your GOV.UK One Login" button  
    Then the page contains the text "Client callback"
    And the journey outcome matches the object:
    """
    {
      "actions": [{
        "action": "landing",
        "success": true
      }, {
        "action": "email-otp",
        "success": true
      }, {
        "action": "verify-password",
        "success": true
      }, {
        "action": "confirm-delete",
        "details": {
          "accountInterventionsStatus": {
            "state": {
              "blocked": false,
              "suspended": true,
              "resetPassword": false,
              "reproveIdentity": false
            }
          },      
          "error": {
            "code": 1004,
            "description": "AccountHasInterventions"
          }      
        },        
        "success": false
      }],
      "email": "testuser@test.null.local",
      "scope": "account-delete",
      "sub": "urn:fdc:gov.uk:default",
      "success": false
    }    
    """

  Scenario: Interventions on account (suspended, reset password)
    Given I go to the journey initiator
    And I select the option beginning with "Suspended, reset password required" in the "Get user account intervention status" select
    And I begin a "account-delete" journey    
    Then the page title is prefixed with "You’ll need to permanently delete your GOV.UK One Login"
  
    Given I click the "Start" button    
    Then the page title is prefixed with "Enter the code sent to your email address"

    Given I enter the correct verification code
    And I click the "Continue" button    
    Then the page title is prefixed with "Enter your password"
  
    Given I enter my password
    And I click the "Continue" button
    Then the page title is prefixed with "Delete your GOV.UK One Login"
  
    Given I click the "Delete your GOV.UK One Login" button  
    Then the page title is prefixed with "Sorry, there is a problem"
    And the response status code should be 200