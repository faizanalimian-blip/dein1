import wixWindow from 'wix-window';
import wixUsers from 'wix-users';
import { insertToBackInStock, getUserName } from 'backend/backInStock.jsw';

let flag;

$w.onReady(function () {
	initPage();
	$w("#submitBackInStockButton").onClick((event) => {
		submit();
	});
});

async function initPage() {
	try {
		if (wixUsers.currentUser.loggedIn) {
			const userId = wixUsers.currentUser.id;
			const name = await getUserName();
			const email = await wixUsers.currentUser.getEmail();
			$w('#firstNameInput').value = name.firstName;
			$w('#emailInput').value = email;
		}
	} catch (err) {
		console.error('Error in calling initPage from lightbox', err);
		return false;
	}
}

async function submit() {
	try {
		const receivedData = wixWindow.lightbox.getContext();
		if (flag) {
			wixWindow.lightbox.close();
			return;
		}

		$w('#submitBackInStockButton').disable;
		$w('#submitBackInStockButton').label = 'Bitte warten...';
		$w('#resultsText').hide();

		if ($w('#firstNameInput').valid && $w('#emailInput').valid && receivedData && receivedData.productId) {

			const firstName = $w('#firstNameInput').value;
			
			const email = $w('#emailInput').value;

			const insertResults = await insertToBackInStock(firstName, email, receivedData.productId);
			if (insertResults) {
				$w('#submitBackInStockButton').label = 'Fertig';
				flag = true;
				$w('#resultsText').text = "Wir haben Ihnen eine Bestätigungs-E-Mail mit einem Bestätigungslink gesendet. Klicken Sie auf den Link in der E-Mail, um Ihre E-Mail-Adresse zu bestätigen.";
			} else {
				$w('#resultsText').text = 'Es ist ein Fehler aufgetreten. Bitte versuchen Sie es später erneut';
				$w('#submitBackInStockButton').label = 'BENACHRICHTIGEN';
			}
		} else {
			$w('#firstNameInput, #emailInput').updateValidityIndication();
			$w('#resultsText').text = 'Bitte alle benötigten Felder ausfüllen';
		}
		$w('#resultsText').show();
		$w('#submitBackInStockButton').enable;

	} catch (err) {
		$w('#resultsText').text = 'Es ist ein Fehler aufgetreten. Bitte versuchen Sie es später erneut';
		$w('#submitBackInStockButton').label = 'SUBMIT';
		console.error('Error in submit in Enter Details lightbox', err);
		return false;
	}
}